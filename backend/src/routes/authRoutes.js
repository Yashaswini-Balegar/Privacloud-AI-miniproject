import express from 'express';
import rateLimit from 'express-rate-limit';
import {
  signup,
  login,
  demoLogin,
  forgotPassword,
  verifyResetOtp,
  resetPassword,
  changePassword,
  me
} from '../controllers/authController.js';
import { requireAuth } from '../middleware/authMiddleware.js';

const router = express.Router();

const authRecoveryLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: process.env.NODE_ENV === 'production' ? 20 : 120,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, error: 'Too many authentication attempts. Please try again later.' }
});

router.post('/signup', signup);
router.post('/login', login);
router.post('/demo-login', demoLogin);
router.post('/forgot-password', authRecoveryLimiter, forgotPassword);
router.post('/verify-reset-otp', authRecoveryLimiter, verifyResetOtp);
router.post('/reset-password', authRecoveryLimiter, resetPassword);
router.post('/change-password', requireAuth, authRecoveryLimiter, changePassword);
router.get('/me', requireAuth, me);

export default router;
