

import express from 'express';
import { registerUser,loginUser } from '../controllers/authController.js';

const router = express.Router();

// Make sure this is .post and NOT .get
router.post('/register', registerUser);
router.post('/login',loginUser)

export default router;