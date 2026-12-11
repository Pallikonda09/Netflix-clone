import express from 'express';
import { protect } from '../middleware/authMiddleware.js';
import {
  syncProgress,
  getContinueWatching,
  getVideoProgress,
} from '../controllers/progressController.js';

const router = express.Router();

router.post('/sync', protect, syncProgress);
router.get('/continue-watching/:profileId', protect, getContinueWatching);
router.get('/:profileId/:videoId', protect, getVideoProgress);

export default router;