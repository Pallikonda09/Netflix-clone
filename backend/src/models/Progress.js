import mongoose from 'mongoose';

const progressSchema = new mongoose.Schema({
  userId: { 
    type: mongoose.Schema.Types.ObjectId, 
    ref: 'User', 
    required: true 
  },
  videoId: { 
    type: mongoose.Schema.Types.ObjectId, 
    ref:'User',
    required: true 
  },
  timestamp: { 
    type: Number, 
    default: 0 // The exact second they are at in the video
  } 
}, { 
  timestamps: true 
});

export default mongoose.model('Progress', progressSchema);