import mongoose from 'mongoose';

const paymentTransactionSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    subscriptionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Subscription',
      default: null,
    },
    planCode: {
      type: String,
      enum: ['basic', 'standard', 'premium'],
      required: true,
    },
    amountInr: { type: Number, required: true },
    currency: { type: String, default: 'INR' },
    status: {
      type: String,
      enum: ['created', 'succeeded', 'failed', 'refunded'],
      default: 'created',
      index: true,
    },
    provider: {
      type: String,
      enum: ['razorpay', 'simulated'],
      default: 'razorpay',
    },
    paymentMethod: {
      type: String,
      enum: ['razorpay', 'upi', 'card', 'netbanking', 'wallet'],
      default: 'razorpay',
    },
    paymentMethodDetails: { type: String, default: '' },
    orderId: { type: String, required: true, index: true },
    paymentId: { type: String, default: '' },
    signatureVerified: { type: Boolean, default: false },
    webhookEventId: { type: String, default: '' },
    receiptNumber: { type: String, default: '' },
    failureReason: { type: String, default: '' },
    actionType: {
      type: String,
      enum: ['subscribe', 'upgrade', 'downgrade', 'renewal'],
      default: 'subscribe',
    },
    paidAt: { type: Date, default: null },
  },
  { timestamps: true }
);

export default mongoose.model('PaymentTransaction', paymentTransactionSchema);
