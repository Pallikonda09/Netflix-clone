import mongoose from 'mongoose';

const userSchema = new mongoose.Schema(
  {
    name: { type: String, trim: true, default: '' },
    email: { type: String, required: true, unique: true, lowercase: true },
    password: { type: String, required: true }, // Hashed via bcrypt
    role: { type: String, enum: ['user', 'admin'], default: 'user' },
    welcomeEmailSent: { type: Boolean, default: false },
    securityAlertsEnabled: { type: Boolean, default: true },

    // Subscription fields (Prep for Task 4)
    subscription: {
      plan: { type: String, enum: ['none', 'basic', 'standard', 'premium'], default: 'none' },
      status: { type: String, enum: ['active', 'past_due', 'canceled', 'unpaid'], default: 'unpaid' },
      currentPeriodEnd: { type: Date },
      razorpayCustomerId: { type: String },
    },
  },
  { timestamps: true }
);

export default mongoose.model('User', userSchema);
