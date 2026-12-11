import crypto from 'crypto';
import Razorpay from 'razorpay';
import SubscriptionPlan from '../models/SubscriptionPlan.js';
import Subscription from '../models/Subscription.js';
import PaymentTransaction from '../models/PaymentTransaction.js';
import User from '../models/User.js';
import {
  sendSubscriptionActivatedEmail,
  sendPaymentReceiptEmail,
  sendPaymentFailedEmail,
} from './emailService.js';

const DEFAULT_PLANS = [
  {
    code: 'basic',
    name: 'Basic',
    tagline: 'Great for solo streaming on 1 screen',
    priceInr: 199,
    currency: 'INR',
    interval: 'monthly',
    maxQuality: '720p',
    maxConcurrentDevices: 1,
    features: ['720p HD Streaming', '1 Simultaneous Device', 'Movies & TV Series', 'AI Mood Search'],
    isPopular: false,
  },
  {
    code: 'standard',
    name: 'Standard',
    tagline: 'Full HD streaming on 2 screens at once',
    priceInr: 499,
    currency: 'INR',
    interval: 'monthly',
    maxQuality: '1080p',
    maxConcurrentDevices: 2,
    features: ['1080p Full HD Streaming', '2 Simultaneous Devices', 'Movies & TV Series', 'AI Personalized Picks'],
    isPopular: true,
  },
  {
    code: 'premium',
    name: 'Premium',
    tagline: 'Ultra HD 4K across 4 screens simultaneously',
    priceInr: 649,
    currency: 'INR',
    interval: 'monthly',
    maxQuality: '4K',
    maxConcurrentDevices: 4,
    features: ['4K Ultra HD + HDR', '4 Simultaneous Devices', 'Priority AI Recommendations', 'All Movies & Series'],
    isPopular: false,
  },
];

export const ensureDefaultPlans = async () => {
  const count = await SubscriptionPlan.countDocuments();
  if (count === 0) {
    await SubscriptionPlan.insertMany(DEFAULT_PLANS);
  }
  return SubscriptionPlan.find({ isActive: true }).sort({ priceInr: 1 }).lean();
};

export const getRazorpayConfig = () => {
  const keyId = process.env.RAZORPAY_KEY_ID || '';
  const keySecret = process.env.RAZORPAY_KEY_SECRET || '';
  const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET || keySecret || process.env.JWT_SECRET || 'test_webhook_secret';
  const hasLiveKeys = Boolean(keyId && keySecret);
  const signingSecret = hasLiveKeys ? keySecret : `${process.env.JWT_SECRET || 'adicinemas_test_secret'}_rzp_sim`;
  return { keyId, keySecret, webhookSecret, hasLiveKeys, signingSecret };
};

export const computeOrderSignature = (orderId, paymentId, secret) =>
  crypto.createHmac('sha256', secret).update(`${orderId}|${paymentId}`).digest('hex');

export const safeTimingCompare = (a, b) => {
  if (!a || !b || a.length !== b.length) return false;
  return crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b));
};

export const getRazorpayClient = () => {
  const { keyId, keySecret, hasLiveKeys } = getRazorpayConfig();
  if (!hasLiveKeys) return null;
  return new Razorpay({ key_id: keyId, key_secret: keySecret });
};

export const createProviderOrder = async ({ amountInr, currency = 'INR', receipt, notes = {} }) => {
  const { keyId, hasLiveKeys } = getRazorpayConfig();
  const razorpay = getRazorpayClient();

  if (hasLiveKeys && razorpay) {
    const order = await razorpay.orders.create({
      amount: Math.round(amountInr * 100),
      currency,
      receipt,
      notes,
    });

    return {
      provider: 'razorpay',
      orderId: order.id,
      amountPaise: order.amount,
      currency: order.currency,
      keyId,
      isSimulated: false,
    };
  }

  // Test-mode signed order fallback when Razorpay keys are not configured in .env
  const orderId = `order_test_${crypto.randomBytes(8).toString('hex')}`;
  return {
    provider: 'simulated',
    orderId,
    amountPaise: Math.round(amountInr * 100),
    currency,
    keyId: 'rzp_test_simulator',
    isSimulated: true,
  };
};

// Synchronize Subscription + User.subscription and send transactional emails
export const activateSubscriptionFromTransaction = async ({
  userId,
  plan,
  transaction,
  provider = 'razorpay',
}) => {
  const now = new Date();
  const periodEnd = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);

  const subscription = await Subscription.findOneAndUpdate(
    { userId },
    {
      $set: {
        userId,
        planCode: plan.code,
        status: 'active',
        provider,
        razorpayOrderId: transaction.orderId,
        razorpayPaymentId: transaction.paymentId,
        currentPeriodStart: now,
        currentPeriodEnd: periodEnd,
        cancelAtPeriodEnd: false,
        canceledAt: null,
      },
    },
    { new: true, upsert: true }
  );

  transaction.subscriptionId = subscription._id;
  if (!transaction.receiptNumber) {
    transaction.receiptNumber = `ADI-${Date.now().toString().slice(-6)}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
  }
  transaction.status = 'succeeded';
  transaction.signatureVerified = true;
  transaction.paidAt = now;
  await transaction.save();

  const user = await User.findByIdAndUpdate(
    userId,
    {
      $set: {
        subscription: {
          plan: plan.code,
          status: 'active',
          currentPeriodEnd: periodEnd,
          razorpayCustomerId: subscription.razorpayCustomerId || '',
        },
      },
    },
    { new: true }
  );

  if (user) {
    sendSubscriptionActivatedEmail(user, { plan, subscription, transaction }).catch((err) =>
      console.error('Subscription activation email error:', err.message)
    );
    sendPaymentReceiptEmail(user, { plan, transaction }).catch((err) =>
      console.error('Payment receipt email error:', err.message)
    );
  }

  return { subscription, transaction };
};

export const markTransactionFailed = async ({ userId, plan, transaction, reason }) => {
  transaction.status = 'failed';
  transaction.failureReason = reason || 'Payment verification failed';
  await transaction.save();

  await Subscription.findOneAndUpdate(
    { userId },
    { $set: { status: 'past_due' } }
  );
  await User.findByIdAndUpdate(userId, {
    $set: { 'subscription.status': 'past_due' },
  });

  const user = await User.findById(userId);
  if (user) {
    sendPaymentFailedEmail(user, { plan, reason: transaction.failureReason }).catch((err) =>
      console.error('Payment failed email error:', err.message)
    );
  }
  return transaction;
};
