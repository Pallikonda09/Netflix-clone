import express from 'express';
import {
  streamVideo,
  saveProgress,
  getProgress,
  getContinueWatching,
} from '../controllers/videoController.js';
import { protect } from '../middleware/authMiddleware.js';

const router = express.Router();

router.post('/progress', protect, saveProgress);
router.get('/progress/:videoId', protect, getProgress);
router.get('/continue-watching', protect, getContinueWatching);
router.get('/:movieId', protect, streamVideo);

export default router;
