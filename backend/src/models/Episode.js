import mongoose from 'mongoose';

const episodeSchema = new mongoose.Schema(
  {
    seriesId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Series',
      required: true,
      index: true,
    },
    seasonId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Season',
      required: true,
      index: true,
    },
    seasonNumber: {
      type: Number,
      required: true,
      min: 1,
    },
    episodeNumber: {
      type: Number,
      required: true,
      min: 1,
    },
    title: {
      type: String,
      required: true,
      trim: true,
    },
    description: {
      type: String,
      trim: true,
      default: '',
    },
    duration: {
      type: Number, // Duration in seconds
      default: 0,
    },
    videoFileName: {
      type: String,
      required: true,
      trim: true,
    },
    thumbnailUrl: {
      type: String,
      default: '',
    },
    airDate: {
      type: Date,
      default: Date.now,
    },
    introStart: {
      type: Number,
      default: 0,
      min: 0,
    },
    introEnd: {
      type: Number,
      default: 15,
      min: 0,
    },
    isPublished: {
      type: Boolean,
      default: true,
    },
  },
  { timestamps: true }
);

episodeSchema.index({ seasonId: 1, episodeNumber: 1 }, { unique: true });
episodeSchema.index({ seriesId: 1, seasonNumber: 1, episodeNumber: 1 });

export default mongoose.model('Episode', episodeSchema);