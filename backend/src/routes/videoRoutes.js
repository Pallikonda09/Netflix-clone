import express from 'express';
import { streamVideo,saveProgress,getProgress,getContinueWatching } from '../controllers/videoController.js';
import { protect } from '../middleware/authMiddleware.js';

const router = express.Router();

router.get('/stream/:movieId', streamVideo);

router.post('/progress', protect, saveProgress)

router.get('/progress/:videoId',protect,protect,getProgress)
router.get('/continue-watching',protect,getContinueWatching )

export default router;