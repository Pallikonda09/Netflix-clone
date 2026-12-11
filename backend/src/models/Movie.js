import mongoose from 'mongoose';

const movieSchema = new mongoose.Schema(
  {
    title: { type: String, required: true },
    description: { type: String, required: true },
    genre: { type: String, required: true }, // e.g., "Action", "Sci-Fi"
    releaseYear: { type: Number, required: true },
    maturityRating: {
      type: String,
      enum: ['G', 'PG', 'PG-13', 'R', 'NC-17'],
      default: 'PG-13',
    },
    language: { type: String, default: 'English' },
    cast: { type: [String], default: [] },
    popularityScore: { type: Number, default: 0 },
    isFeatured: { type: Boolean, default: false },
    isPublished: { type: Boolean, default: true, index: true },
    thumbnailUrl: { type: String, default: '' },
    videoFileName: { type: String, required: true },
  },
  {
    timestamps: true,
  }
);

export default mongoose.model('Movie', movieSchema);
