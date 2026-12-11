import express from 'express';
import { protect } from '../middleware/authMiddleware.js';
import {
  getPlans,
  getBillingStatus,
  createCheckoutOrder,
  verifyPayment,
  handleBillingWebhook,
  cancelSubscription,
  reactivateSubscription,
  reconcilePayments,
} from '../controllers/billingController.js';

const router = express.Router();

// Razorpay webhook (authenticated via HMAC signature, not JWT)
router.post('/webhook', handleBillingWebhook);

router.get('/plans', getPlans);
router.get('/status', protect, getBillingStatus);
router.post('/create-order', protect, createCheckoutOrder);
router.post('/verify-payment', protect, verifyPayment);
router.post('/cancel', protect, cancelSubscription);
router.post('/reactivate', protect, reactivateSubscription);
router.post('/reconcile', protect, reconcilePayments);

export default router;
