import mongoose from 'mongoose';

const profileSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  name: { type: String, required: true },
  avatarUrl: { type: String },
  isKidsProfile: { type: Boolean, default: false },
  maturityLevel: { type: String, enum: ['G', 'PG', 'PG-13', 'R', 'NC-17'], default: 'R' },
  preferredLanguage: { type: String, default: 'English' },
  
  // Prep for Task 1 (AI Recommendations)
  genrePreferences: [{ type: String }], 
}, { timestamps: true });

export default mongoose.model('Profile', profileSchema);