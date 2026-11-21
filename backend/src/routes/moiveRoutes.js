import express from 'express';
import { addMovie, getMovies,getMovieById, deleteMovie } from '../controllers/movieController.js';
import { adminOnly, protect } from '../middleware/authMiddleware.js';
import User from '../models/User.js';

const router = express.Router();

// Anyone logged in can add a movie (later we can restrict this to Admins)
// router.post('/', protect, addMovie);

// Fetch the full catalog or search/filter
router.get('/', getMovies);
router.get('/:id', getMovieById);


// only admins can access
router.post('/', protect, adminOnly, addMovie)
router.delete('/:id', protect, adminOnly, deleteMovie)

export default router;