import express from 'express';
import { protect, adminOnly } from '../middleware/authMiddleware.js';
import {
  getAnalyticsDashboard,
  getAdminUsers,
  updateUserRole,
  getUserSessionsAdmin,
  revokeSessionAdmin,
  getAdminProfiles,
  getAdminPlans,
  updateAdminPlan,
  getAdminPayments,
  getAuditLogs,
  exportAdminCsv,
} from '../controllers/adminController.js';

const router = express.Router();

// Enforce authentication and admin role on every admin route
router.use(protect, adminOnly);

router.get('/analytics', getAnalyticsDashboard);
router.get('/users', getAdminUsers);
router.patch('/users/:userId/role', updateUserRole);
router.get('/users/:userId/sessions', getUserSessionsAdmin);
router.delete('/sessions/:sessionId', revokeSessionAdmin);
router.get('/profiles', getAdminProfiles);
router.get('/plans', getAdminPlans);
router.put('/plans/:planId', updateAdminPlan);
router.get('/payments', getAdminPayments);
router.get('/audit-logs', getAuditLogs);
router.get('/export/:resource', exportAdminCsv);

export default router;
