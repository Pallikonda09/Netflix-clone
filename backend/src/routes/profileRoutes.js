import express from 'express';
import { protect } from '../middleware/authMiddleware.js';
import { getProfiles, createProfile } from '../controllers/profileController.js';

const router = express.Router();

router.get('/', protect, getProfiles);
router.post('/', protect, createProfile);

export default router;