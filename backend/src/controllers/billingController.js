import crypto from 'crypto';
import SubscriptionPlan from '../models/SubscriptionPlan.js';
import Subscription from '../models/Subscription.js';
import PaymentTransaction from '../models/PaymentTransaction.js';
import WebhookEvent from '../models/WebhookEvent.js';
import Session from '../models/Session.js';
import User from '../models/User.js';
import {
  ensureDefaultPlans,
  getRazorpayConfig,
  getRazorpayClient,
  createProviderOrder,
  computeOrderSignature,
  safeTimingCompare,
  activateSubscriptionFromTransaction,
  markTransactionFailed,
} from '../services/billingService.js';
import {
  sendSubscriptionCanceledEmail,
  sendRenewalReminderEmail,
} from '../services/emailService.js';

// GET /api/billing/plans - Public/authenticated list of active plans
export const getPlans = async (req, res) => {
  try {
    const plans = await ensureDefaultPlans();
    res.json({ plans });
  } catch (error) {
    console.error('Get plans error:', error);
    res.status(500).json({ message: 'Failed to load subscription plans' });
  }
};

// GET /api/billing/status - Current user's subscription, active devices count, and payment history
export const getBillingStatus = async (req, res) => {
  try {
    const userId = req.user._id;
    const plans = await ensureDefaultPlans();

    let subscription = await Subscription.findOne({ userId });

    // Auto-expire subscription if billing period has ended
    if (
      subscription &&
      ['active', 'canceled'].includes(subscription.status) &&
      subscription.currentPeriodEnd &&
      new Date(subscription.currentPeriodEnd) < new Date()
    ) {
      subscription.status = 'expired';
      await subscription.save();
      await User.findByIdAndUpdate(userId, {
        $set: { 'subscription.status': 'expired' },
      });
    }

    const activePlan =
      plans.find((p) => p.code === subscription?.planCode) || null;

    const [activeSessionsCount, transactions] = await Promise.all([
      Session.countDocuments({
        userId,
        isActive: true,
        expiresAt: { $gt: new Date() },
      }),
      PaymentTransaction.find({ userId })
        .sort({ createdAt: -1 })
        .limit(25)
        .lean(),
    ]);

    const { hasLiveKeys, keyId } = getRazorpayConfig();

    res.json({
      plans,
      subscription: subscription ? subscription.toObject() : null,
      activePlan,
      activeDevicesCount: activeSessionsCount,
      transactions,
      razorpayConfigured: hasLiveKeys,
      razorpayKeyPrefix: hasLiveKeys ? keyId.slice(0, 14) : '',
    });
  } catch (error) {
    console.error('Get billing status error:', error);
    res.status(500).json({ message: 'Failed to load billing status' });
  }
};

// POST /api/billing/create-order - Create Razorpay Test Mode order or signed test-simulator order
export const createCheckoutOrder = async (req, res) => {
  try {
    const userId = req.user._id;
    const { planCode, actionType = 'subscribe' } = req.body;

    const plans = await ensureDefaultPlans();
    const plan = plans.find((p) => p.code === planCode);
    if (!plan) {
      return res.status(400).json({ message: 'Invalid subscription plan selected' });
    }

    const receipt = `rcpt_${Date.now().toString().slice(-8)}`;
    const order = await createProviderOrder({
      amountInr: plan.priceInr,
      currency: plan.currency,
      receipt,
      notes: { userId: userId.toString(), planCode: plan.code, actionType },
    });

    await PaymentTransaction.create({
      userId,
      planCode: plan.code,
      amountInr: plan.priceInr,
      currency: plan.currency,
      status: 'created',
      provider: order.provider,
      orderId: order.orderId,
      actionType: ['subscribe', 'upgrade', 'downgrade', 'renewal'].includes(actionType)
        ? actionType
        : 'subscribe',
    });

    // Server-signed authorization token for test-mode simulator (never exposes secret)
    const testAuthSignature = order.isSimulated
      ? computeOrderSignature(order.orderId, userId.toString(), getRazorpayConfig().signingSecret)
      : null;

    res.status(201).json({
      orderId: order.orderId,
      amountPaise: order.amountPaise,
      amountInr: plan.priceInr,
      currency: order.currency,
      keyId: order.keyId,
      isSimulated: order.isSimulated,
      testAuthSignature,
      plan,
    });
  } catch (error) {
    console.error('Create checkout order error:', error);
    res.status(500).json({ message: error.message || 'Failed to create checkout order' });
  }
};

// POST /api/billing/verify-payment - Cryptographically verify Razorpay or Test Simulator signature
export const verifyPayment = async (req, res) => {
  try {
    const userId = req.user._id;
    const {
      orderId,
      paymentId,
      signature,
      testAuthSignature,
      paymentMethod = 'razorpay',
      paymentMethodDetails = '',
      simulateFailure = false,
      failureReason = 'Simulated card decline in Test Mode',
    } = req.body;

    if (!orderId) {
      return res.status(400).json({ message: 'orderId is required' });
    }

    const transaction = await PaymentTransaction.findOne({ orderId, userId });
    if (!transaction) {
      return res.status(404).json({ message: 'Order transaction not found' });
    }

    if (transaction.status === 'succeeded') {
      const subscription = await Subscription.findOne({ userId });
      return res.json({
        message: 'Payment already verified',
        subscription,
        transaction,
      });
    }

    const plans = await ensureDefaultPlans();
    const plan = plans.find((p) => p.code === transaction.planCode);
    if (!plan) {
      return res.status(400).json({ message: 'Associated plan not found' });
    }

    if (['razorpay', 'upi', 'card', 'netbanking', 'wallet'].includes(paymentMethod)) {
      transaction.paymentMethod = paymentMethod;
    }
    if (paymentMethodDetails) {
      transaction.paymentMethodDetails = String(paymentMethodDetails).slice(0, 80);
    }

    if (simulateFailure) {
      await markTransactionFailed({
        userId,
        plan,
        transaction,
        reason: failureReason,
      });
      return res.status(402).json({
        message: failureReason,
        transaction,
      });
    }

    const { signingSecret } = getRazorpayConfig();

    if (transaction.provider === 'simulated') {
      const expectedAuth = computeOrderSignature(
        orderId,
        userId.toString(),
        signingSecret
      );
      if (!safeTimingCompare(String(testAuthSignature || ''), expectedAuth)) {
        await markTransactionFailed({
          userId,
          plan,
          transaction,
          reason: 'Invalid test-mode order authorization signature',
        });
        return res.status(400).json({ message: 'Payment signature verification failed' });
      }
      transaction.paymentId = paymentId || `pay_test_${crypto.randomBytes(6).toString('hex')}`;
    } else {
      if (!paymentId || !signature) {
        return res.status(400).json({ message: 'paymentId and signature are required' });
      }
      const expectedSig = computeOrderSignature(orderId, paymentId, signingSecret);
      if (!safeTimingCompare(String(signature), expectedSig)) {
        await markTransactionFailed({
          userId,
          plan,
          transaction,
          reason: 'Razorpay signature mismatch',
        });
        return res.status(400).json({ message: 'Razorpay payment signature verification failed' });
      }
      transaction.paymentId = paymentId;
    }

    const result = await activateSubscriptionFromTransaction({
      userId,
      plan,
      transaction,
      provider: transaction.provider,
    });

    res.json({
      message: `${plan.name} subscription activated!`,
      subscription: result.subscription,
      transaction: result.transaction,
    });
  } catch (error) {
    console.error('Verify payment error:', error);
    res.status(500).json({ message: 'Failed to verify payment' });
  }
};

// POST /api/billing/webhook - Idempotent Razorpay Webhook handler with HMAC verification
export const handleBillingWebhook = async (req, res) => {
  try {
    const signature = req.headers['x-razorpay-signature'];
    const { webhookSecret } = getRazorpayConfig();
    const rawBody = req.rawBody || JSON.stringify(req.body || {});

    const expectedSig = crypto
      .createHmac('sha256', webhookSecret)
      .update(rawBody)
      .digest('hex');

    if (!safeTimingCompare(String(signature || ''), expectedSig)) {
      return res.status(400).json({ message: 'Invalid webhook signature' });
    }

    const eventId =
      req.headers['x-razorpay-event-id'] ||
      req.body?.id ||
      crypto.createHash('sha256').update(rawBody).digest('hex');
    const eventType = req.body?.event || 'unknown';

    // Idempotency guard: ignore duplicate deliveries of the same webhook event
    const existingEvent = await WebhookEvent.findOne({ eventId });
    if (existingEvent) {
      return res.status(200).json({ received: true, duplicate: true });
    }

    await WebhookEvent.create({
      eventId,
      provider: 'razorpay',
      eventType,
      payload: req.body,
    });

    const paymentEntity = req.body?.payload?.payment?.entity;
    const orderId = paymentEntity?.order_id;

    if (orderId) {
      const transaction = await PaymentTransaction.findOne({ orderId });
      if (transaction) {
        const plans = await ensureDefaultPlans();
        const plan = plans.find((p) => p.code === transaction.planCode);

        if (eventType === 'payment.captured' && transaction.status !== 'succeeded' && plan) {
          transaction.paymentId = paymentEntity.id || transaction.paymentId;
          transaction.webhookEventId = eventId;
          await activateSubscriptionFromTransaction({
            userId: transaction.userId,
            plan,
            transaction,
            provider: 'razorpay',
          });
        } else if (eventType === 'payment.failed' && transaction.status !== 'failed') {
          transaction.webhookEventId = eventId;
          await markTransactionFailed({
            userId: transaction.userId,
            plan,
            transaction,
            reason: paymentEntity.error_description || 'Payment failed via webhook',
          });
        }
      }
    }

    res.status(200).json({ received: true, duplicate: false });
  } catch (error) {
    console.error('Webhook error:', error);
    res.status(500).json({ message: 'Webhook processing failed' });
  }
};

// POST /api/billing/cancel - Cancel active subscription (at period end or immediately)
export const cancelSubscription = async (req, res) => {
  try {
    const userId = req.user._id;
    const { immediate = false } = req.body || {};

    const subscription = await Subscription.findOne({ userId });
    if (!subscription || !['active', 'past_due'].includes(subscription.status)) {
      return res.status(400).json({ message: 'No active subscription to cancel' });
    }

    subscription.cancelAtPeriodEnd = !immediate;
    subscription.canceledAt = new Date();
    if (immediate) {
      subscription.status = 'canceled';
    }
    await subscription.save();

    await User.findByIdAndUpdate(userId, {
      $set: {
        'subscription.status': immediate ? 'canceled' : subscription.status,
      },
    });

    const plans = await ensureDefaultPlans();
    const plan = plans.find((p) => p.code === subscription.planCode);

    sendSubscriptionCanceledEmail(req.user, { plan, subscription }).catch((err) =>
      console.error('Cancel email error:', err.message)
    );

    res.json({
      message: immediate
        ? 'Subscription canceled immediately'
        : 'Subscription will cancel at the end of your billing period',
      subscription,
    });
  } catch (error) {
    console.error('Cancel subscription error:', error);
    res.status(500).json({ message: 'Failed to cancel subscription' });
  }
};

// POST /api/billing/reactivate - Resume auto-renewal if canceled before period end
export const reactivateSubscription = async (req, res) => {
  try {
    const userId = req.user._id;
    const subscription = await Subscription.findOne({ userId });

    if (!subscription || subscription.status !== 'active' || !subscription.cancelAtPeriodEnd) {
      return res.status(400).json({ message: 'No scheduled cancellation to resume' });
    }

    subscription.cancelAtPeriodEnd = false;
    subscription.canceledAt = null;
    await subscription.save();

    res.json({
      message: 'Auto-renewal resumed! Your subscription remains active.',
      subscription,
    });
  } catch (error) {
    console.error('Reactivate subscription error:', error);
    res.status(500).json({ message: 'Failed to resume subscription' });
  }
};

// POST /api/billing/reconcile - Reconcile pending orders & check expired subscriptions
export const reconcilePayments = async (req, res) => {
  try {
    const userId = req.user._id;
    const { hasLiveKeys } = getRazorpayConfig();
    const razorpay = getRazorpayClient();

    const pendingTxs = await PaymentTransaction.find({
      userId,
      status: 'created',
    });

    let reconciledCount = 0;

    if (hasLiveKeys && razorpay && pendingTxs.length > 0) {
      const plans = await ensureDefaultPlans();

      for (const tx of pendingTxs) {
        if (!tx.orderId.startsWith('order_') || tx.provider !== 'razorpay') continue;
        try {
          const data = await razorpay.orders.fetchPayments(tx.orderId);
          const captured = (data.items || []).find((p) => p.status === 'captured');
          const failed = (data.items || []).find((p) => p.status === 'failed');
          const plan = plans.find((p) => p.code === tx.planCode);

          if (captured && plan) {
            tx.paymentId = captured.id;
            await activateSubscriptionFromTransaction({
              userId,
              plan,
              transaction: tx,
              provider: 'razorpay',
            });
            reconciledCount++;
          } else if (failed) {
            await markTransactionFailed({
              userId,
              plan,
              transaction: tx,
              reason: failed.error_description || 'Reconciled failed payment',
            });
            reconciledCount++;
          }
        } catch {
          // Continue reconciling remaining transactions
        }
      }
    }

    // Expire stale simulated/abandoned orders older than 1 hour
    const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000);
    const staleResult = await PaymentTransaction.updateMany(
      { userId, status: 'created', createdAt: { $lt: oneHourAgo } },
      { $set: { status: 'failed', failureReason: 'Checkout expired before completion' } }
    );

    const subscription = await Subscription.findOne({ userId });
    if (subscription?.status === 'active' && !subscription.cancelAtPeriodEnd && subscription.currentPeriodEnd) {
      const daysUntilRenewal =
        (new Date(subscription.currentPeriodEnd).getTime() - Date.now()) / (1000 * 60 * 60 * 24);
      if (daysUntilRenewal <= 3 && daysUntilRenewal > 0 && !subscription.renewalReminderSentAt) {
        const plans = await ensureDefaultPlans();
        const plan = plans.find((p) => p.code === subscription.planCode);
        if (plan) {
          subscription.renewalReminderSentAt = new Date();
          await subscription.save();
          sendRenewalReminderEmail(req.user, { plan, subscription }).catch(() => {});
        }
      }
    }

    res.json({
      message: `Reconciliation complete (${reconciledCount} updated, ${staleResult.modifiedCount} expired checkouts closed)`,
      reconciledCount,
      expiredCheckouts: staleResult.modifiedCount,
    });
  } catch (error) {
    console.error('Reconcile payments error:', error);
    res.status(500).json({ message: 'Failed to reconcile payments' });
  }
};
