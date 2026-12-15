import express from 'express';
import {
  getPersonalActivity,
  getProtectedAuditTrail,
  archivePersonalEvent,
  bulkArchivePersonalEvents,
  restorePersonalEvent,
  bulkRestorePersonalEvents,
  deletePersonalEvent,
  bulkDeletePersonalEvents,
  clearMyPersonalHistory,
  exportPersonalHistory,
  rejectProtectedModification
} from '../controllers/auditController.js';
import { requireAuth } from '../middleware/authMiddleware.js';

const router = express.Router();

router.use(requireAuth);

// Layer 1: Personal Activity History (User-managed, strictly isolated to req.user.id)
router.get('/personal', getPersonalActivity);
router.get('/personal/export', exportPersonalHistory);
router.patch('/personal/:id/archive', archivePersonalEvent);
router.patch('/personal/:id/restore', restorePersonalEvent);
router.post('/personal/bulk-archive', bulkArchivePersonalEvents);
router.post('/personal/bulk-restore', bulkRestorePersonalEvents);
router.post('/personal/bulk-delete', bulkDeletePersonalEvents);
router.delete('/personal/:id', deletePersonalEvent);
router.delete('/personal', clearMyPersonalHistory);

// Layer 2: Protected Security Audit Trail (Read-only, immutable for users)
router.get('/protected', getProtectedAuditTrail);
router.patch('/protected/*', rejectProtectedModification);
router.put('/protected/*', rejectProtectedModification);
router.delete('/protected/*', rejectProtectedModification);
router.delete('/protected', rejectProtectedModification);

export default router;
