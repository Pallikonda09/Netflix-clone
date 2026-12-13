import Subscription from '../models/Subscription.js';
import SubscriptionPlan from '../models/SubscriptionPlan.js';
import Session from '../models/Session.js';
import User from '../models/User.js';

/**
 * Enforce active subscription & simultaneous-device limit for streaming.
 * Admins bypass subscription gates.
 * When ENFORCE_SUBSCRIPTION=true, an active non-expired subscription is required for all streams.
 * Otherwise, featured/premium titles and multi-device limits are enforced when subscribed.
 */
export const verifyPlaybackEntitlement = async ({ user, isPremiumContent = false }) => {
  if (!user) {
    return { allowed: false, status: 401, code: 'UNAUTHORIZED', message: 'Authentication required' };
  }
  if (user.role === 'admin') {
    return { allowed: true, maxQuality: '4K' };
  }

  const sub = await Subscription.findOne({ userId: user._id });

  // Expire elapsed periods automatically
  if (
    sub &&
    ['active', 'canceled'].includes(sub.status) &&
    sub.currentPeriodEnd &&
    new Date(sub.currentPeriodEnd) < new Date()
  ) {
    sub.status = 'expired';
    await sub.save();
    await User.findByIdAndUpdate(user._id, {
      $set: { 'subscription.status': 'expired' },
    });
  }

  const hasActiveSub =
    sub &&
    sub.status === 'active' &&
    (!sub.currentPeriodEnd || new Date(sub.currentPeriodEnd) >= new Date());

  // Enforce active subscription for all non-admin users by default (set ENFORCE_SUBSCRIPTION=false to disable)
  const strictMode = process.env.ENFORCE_SUBSCRIPTION !== 'false';

  if (!hasActiveSub && (strictMode || isPremiumContent)) {
    return {
      allowed: false,
      status: 402,
      code: 'SUBSCRIPTION_REQUIRED',
      message: 'An active subscription plan is required to stream this title. Choose a plan in Billing.',
    };
  }

  if (hasActiveSub) {
    const plan = await SubscriptionPlan.findOne({ code: sub.planCode }).lean();
    const maxDevices = plan?.maxConcurrentDevices || 1;
    const activeSessions = await Session.countDocuments({
      userId: user._id,
      isActive: true,
      expiresAt: { $gt: new Date() },
    });

    if (activeSessions > maxDevices) {
      return {
        allowed: false,
        status: 403,
        code: 'DEVICE_LIMIT_REACHED',
        message: `Your ${plan?.name || sub.planCode} plan allows ${maxDevices} simultaneous device(s), but ${activeSessions} are active. Upgrade your plan or sign out another device.`,
      };
    }

    return {
      allowed: true,
      maxQuality: plan?.maxQuality || '720p',
      planCode: sub.planCode,
    };
  }

  return { allowed: true, maxQuality: '720p', planCode: 'free' };
};
