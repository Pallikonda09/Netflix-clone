import express, { Router } from "express"
import { getPersonalizedRecommendations, moodSearch} from "../controllers/aiController.js"
import {protect} from '../middleware/authMiddleware.js'


const router = express.Router()

router.get('/recommendations', protect, getPersonalizedRecommendations)
router.post('/mood-search', protect, moodSearch)



export default router