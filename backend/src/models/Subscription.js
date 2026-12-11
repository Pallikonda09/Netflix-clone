import mongoose from 'mongoose';

const subscriptionSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      unique: true,
      index: true,
    },
    planCode: {
      type: String,
      enum: ['none', 'basic', 'standard', 'premium'],
      default: 'none',
    },
    status: {
      type: String,
      enum: ['active', 'past_due', 'canceled', 'expired', 'pending'],
      default: 'pending',
      index: true,
    },
    provider: {
      type: String,
      enum: ['razorpay', 'simulated'],
      default: 'razorpay',
    },
    razorpayCustomerId: { type: String, default: '' },
    razorpayOrderId: { type: String, default: '' },
    razorpayPaymentId: { type: String, default: '' },
    currentPeriodStart: { type: Date, default: null },
    currentPeriodEnd: { type: Date, default: null },
    cancelAtPeriodEnd: { type: Boolean, default: false },
    canceledAt: { type: Date, default: null },
    renewalReminderSentAt: { type: Date, default: null },
  },
  { timestamps: true }
);

export default mongoose.model('Subscription', subscriptionSchema);
