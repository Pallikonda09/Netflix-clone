import express from 'express';
import { protect, adminOnly } from '../middleware/authMiddleware.js';
import {
  getAllSeries,
  getSeriesById,
  streamEpisode,
  createSeries,
  updateSeries,
  createSeason,
  updateSeason,
  deleteSeason,
  createEpisode,
  updateEpisode,
  seedSampleSeries,
  deleteSeries,
  deleteEpisode,
  listLocalVideos,
  uploadLocalVideo,
  uploadLocalPoster,
} from '../controllers/seriesController.js';

const router = express.Router();

// Episode streaming route (authenticates via ?token= query or Bearer header)
router.get('/episodes/:episodeId/stream', streamEpisode);

// Admin video file management (placed BEFORE /:seriesId so Express does not treat them as IDs)
router.get('/local-videos', protect, adminOnly, listLocalVideos);
router.post('/upload-video', protect, adminOnly, uploadLocalVideo);
router.post('/upload-poster', protect, adminOnly, uploadLocalPoster);

// Seed sample TV series for instant testing
router.post('/seed', protect, seedSampleSeries);

// Public authenticated browse routes
router.get('/', protect, getAllSeries);
router.get('/:seriesId', protect, getSeriesById);

// Admin-protected Series, Season & Episode CRUD routes
router.post('/', protect, adminOnly, createSeries);
router.put('/:seriesId', protect, adminOnly, updateSeries);
router.delete('/:seriesId', protect, adminOnly, deleteSeries);

router.post('/:seriesId/seasons', protect, adminOnly, createSeason);
router.put('/:seriesId/seasons/:seasonId', protect, adminOnly, updateSeason);
router.delete('/:seriesId/seasons/:seasonId', protect, adminOnly, deleteSeason);

router.post('/:seriesId/seasons/:seasonId/episodes', protect, adminOnly, createEpisode);
router.put('/:seriesId/episodes/:episodeId', protect, adminOnly, updateEpisode);
router.delete('/:seriesId/episodes/:episodeId', protect, adminOnly, deleteEpisode);

export default router;
