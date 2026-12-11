import express from 'express';
import { protect } from '../middleware/authMiddleware.js';
import {
  getMySessions,
  updateAlertPreference,
  revokeSession,
  revokeAllOtherSessions,
} from '../controllers/sessionController.js';

const router = express.Router();

router.get('/', protect, getMySessions);
router.patch('/alert-preference', protect, updateAlertPreference);
router.delete('/:sessionId', protect, revokeSession);
router.delete('/', protect, revokeAllOtherSessions);

export default router;
