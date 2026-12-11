import mongoose from 'mongoose';

const seasonSchema = new mongoose.Schema(
  {
    seriesId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Series',
      required: true,
      index: true,
    },
    seasonNumber: {
      type: Number,
      required: true,
      min: 1,
    },
    title: {
      type: String,
      trim: true,
      default: function () {
        return `Season ${this.seasonNumber}`;
      },
    },
    description: {
      type: String,
      trim: true,
      default: '',
    },
    releaseYear: {
      type: Number,
      default: () => new Date().getFullYear(),
    },
    posterUrl: {
      type: String,
      default: '',
    },
  },
  { timestamps: true }
);

seasonSchema.index({ seriesId: 1, seasonNumber: 1 }, { unique: true });

export default mongoose.model('Season', seasonSchema);