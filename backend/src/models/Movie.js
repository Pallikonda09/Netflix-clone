import mongoose from 'mongoose';

const movieSchema = new mongoose.Schema({
  title: { type: String, required: true },
  description: { type: String, required: true },
  genre: { type: String, required: true }, // e.g., "Action", "Sci-Fi"
  releaseYear: { type: Number, required: true },
  thumbnailUrl: { type: String, required: true }, // Link to the poster image
  videoFileName: { type: String, required: true } // e.g., "test-movie.mp4"
}, { 
  timestamps: true 
});

export default mongoose.model('Movie', movieSchema);