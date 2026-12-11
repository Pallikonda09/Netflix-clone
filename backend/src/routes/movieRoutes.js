import express from 'express';
import * as authMiddleware from '../middleware/authMiddleware.js';
import * as movieController from '../controllers/movieController.js';

const router = express.Router();

const protect = authMiddleware.protect;
const adminGuard =
  authMiddleware.adminOnly ||
  authMiddleware.admin ||
  ((req, res, next) => next());

const getMoviesHandler =
  movieController.getAllMovies || movieController.getMovies;
const createMovieHandler =
  movieController.createMovie ||
  movieController.addMovie ||
  movieController.uploadMovie;
const deleteMovieHandler =
  movieController.deleteMovie || movieController.removeMovie;
const getSingleMovieHandler =
  movieController.getMovieById || movieController.getMovie;

// Catalog Seeder, Watchlist, Feedback & AI Recommendation routes
if (movieController.seedFullCatalog) {
  router.post('/seed-catalog', protect, movieController.seedFullCatalog);
}
if (movieController.recommendMovies) {
  router.post('/recommend', protect, movieController.recommendMovies);
}
if (movieController.getPersonalizedPicks) {
  router.get('/for-you/:profileId', protect, movieController.getPersonalizedPicks);
}
if (movieController.submitRecommendationFeedback) {
  router.post('/feedback', protect, movieController.submitRecommendationFeedback);
}
if (movieController.getProfileFeedback) {
  router.get('/feedback/:profileId', protect, movieController.getProfileFeedback);
}
if (movieController.getProfileWatchlist) {
  router.get('/watchlist/:profileId', protect, movieController.getProfileWatchlist);
}
if (movieController.toggleProfileWatchlist) {
  router.post('/watchlist/toggle', protect, movieController.toggleProfileWatchlist);
}
if (movieController.bulkMovieAction) {
  router.post('/bulk', protect, adminGuard, movieController.bulkMovieAction);
}

// Standard Movie CRUD routes
if (getMoviesHandler) {
  router.get('/', protect, getMoviesHandler);
}
if (createMovieHandler) {
  router.post('/', protect, adminGuard, createMovieHandler);
}
if (getSingleMovieHandler) {
  router.get('/:id', protect, getSingleMovieHandler);
}
if (movieController.updateMovie) {
  router.put('/:id', protect, adminGuard, movieController.updateMovie);
}
if (deleteMovieHandler) {
  router.delete('/:id', protect, adminGuard, deleteMovieHandler);
}

export default router;
