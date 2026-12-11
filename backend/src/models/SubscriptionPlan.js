import mongoose from 'mongoose';

const subscriptionPlanSchema = new mongoose.Schema(
  {
    code: {
      type: String,
      enum: ['basic', 'standard', 'premium'],
      required: true,
      unique: true,
    },
    name: { type: String, required: true },
    tagline: { type: String, default: '' },
    priceInr: { type: Number, required: true, min: 0 },
    currency: { type: String, default: 'INR' },
    interval: { type: String, enum: ['monthly'], default: 'monthly' },
    maxQuality: { type: String, enum: ['720p', '1080p', '4K'], required: true },
    maxConcurrentDevices: { type: Number, required: true, min: 1 },
    features: { type: [String], default: [] },
    isPopular: { type: Boolean, default: false },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

export default mongoose.model('SubscriptionPlan', subscriptionPlanSchema);
