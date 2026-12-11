import mongoose from 'mongoose';

const recommendationFeedbackSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    profileId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Profile',
      required: true,
      index: true,
    },
    itemId: {
      type: mongoose.Schema.Types.ObjectId,
      required: true,
    },
    contentType: {
      type: String,
      enum: ['movie', 'series'],
      default: 'movie',
    },
    feedbackType: {
      type: String,
      enum: ['not_interested', 'more_like_this', 'already_watched'],
      required: true,
    },
  },
  { timestamps: true }
);

recommendationFeedbackSchema.index({ profileId: 1, itemId: 1 }, { unique: true });

export default mongoose.model('RecommendationFeedback', recommendationFeedbackSchema);
