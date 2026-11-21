import express from 'express';
import { getMySessions,revokeSession } from '../controllers/sessionController.js';
import { protect } from '../middleware/authMiddleware.js'; // Import the bouncer

const router = express.Router();

// Notice we put 'protect' BEFORE 'getMySessions'
// The request must pass through the bouncer first!
router.get('/my-sessions', protect, getMySessions);
router.delete('/:sessionId', protect, revokeSession)

export default router;