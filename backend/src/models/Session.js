import mongoose from 'mongoose';

const sessionSchema = new mongoose.Schema({
  userId: { 
    type: mongoose.Schema.Types.ObjectId, 
    ref: 'User', 
    required: true 
  },
  deviceType: { type: String, default: 'Desktop' },
  browser: { type: String, default: 'Unknown' },
  os: { type: String, default: 'Unknown' },
  ipAddress: { type: String, default: 'Unknown' },
  
  // This is how we allow "Remote Logout" later
  isValid: { type: Boolean, default: true } 
}, { 
  timestamps: true // Tracks exactly when they logged in
});

const Session = mongoose.model('Session', sessionSchema);

export default Session;