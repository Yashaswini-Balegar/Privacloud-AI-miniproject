import crypto from 'crypto';
import { isConfigured, supabase, createSupabaseAuthClient, localStore } from '../config/supabase.js';
import { hashPassword, verifyPassword, generateAuthToken } from '../utils/authUtils.js';
import { generateOTP, hashOTP, hashToken } from '../utils/patterns.js';
import { isSmtpConfigured, sendPasswordResetEmail } from '../services/emailService.js';
import { recordAuditEvent } from '../services/auditService.js';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function validatePasswordInput(password, label = 'Password') {
  if (!password || typeof password !== 'string' || password.length < 6) {
    return `${label} must be at least 6 characters long.`;
  }
  if (password.length > 128) {
    return `${label} must not exceed 128 characters.`;
  }
  return null;
}

function safeTimingEqualHex(hexA, hexB) {
  if (!hexA || !hexB || typeof hexA !== 'string' || typeof hexB !== 'string') return false;
  try {
    const bufA = Buffer.from(hexA, 'hex');
    const bufB = Buffer.from(hexB, 'hex');
    if (bufA.length === 0 || bufA.length !== bufB.length) return false;
    return crypto.timingSafeEqual(bufA, bufB);
  } catch {
    return false;
  }
}

/**
 * Handle User Registration
 */
export async function signup(req, res) {
  try {
    const { email, password, name } = req.body;

    if (!email || typeof email !== 'string' || !EMAIL_REGEX.test(email.trim())) {
      return res.status(400).json({
        success: false,
        error: 'Please provide a valid email address.'
      });
    }

    const passwordErr = validatePasswordInput(password, 'Password');
    if (passwordErr) {
      return res.status(400).json({
        success: false,
        error: passwordErr
      });
    }

    const cleanEmail = email.trim().toLowerCase();

    // 1. Production Supabase Auth
    if (isConfigured && supabase) {
      const authClient = createSupabaseAuthClient();
      const { data, error } = await authClient.auth.signUp({
        email: cleanEmail,
        password,
        options: {
          data: { name: name || cleanEmail.split('@')[0] }
        }
      });

      if (error) {
        return res.status(400).json({
          success: false,
          error: error.message
        });
      }

      await recordAuditEvent({
        userId: data.user.id,
        eventType: 'AUTH_SIGNUP',
        eventStatus: 'SUCCESS',
        safeMetadata: { email: cleanEmail, provider: 'supabase' }
      });

      return res.status(201).json({
        success: true,
        user: {
          id: data.user.id,
          email: data.user.email,
          name: data.user.user_metadata?.name || data.user.email.split('@')[0]
        },
        token: data.session?.access_token || generateAuthToken(data.user)
      });
    }

    // 2. Standalone / Local Enclave Mode with Real Local Persistence
    const existingUser = await localStore.findUserByEmail(cleanEmail);
    if (existingUser) {
      return res.status(400).json({
        success: false,
        error: 'An account with this email address already exists. Please sign in instead.'
      });
    }

    const { salt, hash } = hashPassword(password);
    const userId = crypto.randomUUID();
    const newUser = {
      id: userId,
      email: cleanEmail,
      name: name || cleanEmail.split('@')[0],
      password_hash: hash,
      salt: salt,
      token_version: 0,
      created_at: new Date().toISOString()
    };

    await localStore.insertUser(newUser);

    const token = generateAuthToken(newUser);

    await recordAuditEvent({
      userId: newUser.id,
      eventType: 'AUTH_SIGNUP',
      eventStatus: 'SUCCESS',
      safeMetadata: { email: cleanEmail, provider: 'local' }
    });

    return res.status(201).json({
      success: true,
      user: {
        id: newUser.id,
        email: newUser.email,
        name: newUser.name
      },
      token
    });
  } catch (err) {
    console.error('Signup error:', err);
    return res.status(500).json({
      success: false,
      error: 'Failed to create vault account. Please try again.'
    });
  }
}

/**
 * Handle User Login & Credential Verification
 */
export async function login(req, res) {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({
        success: false,
        error: 'Email address and password are required.'
      });
    }

    const cleanEmail = email.trim().toLowerCase();

    // 1. Production Supabase Auth
    if (isConfigured && supabase) {
      const authClient = createSupabaseAuthClient();
      const { data, error } = await authClient.auth.signInWithPassword({
        email: cleanEmail,
        password
      });

      if (error) {
        await recordAuditEvent({
          userId: null,
          eventType: 'AUTH_FAILURE',
          eventStatus: 'FAILURE',
          safeMetadata: { email: cleanEmail, reason: 'INVALID_CREDENTIALS' },
          recordPersonal: false
        });
        return res.status(401).json({
          success: false,
          error: error.message || 'Invalid email or password.'
        });
      }

      await recordAuditEvent({
        userId: data.user.id,
        eventType: 'AUTH_LOGIN',
        eventStatus: 'SUCCESS',
        safeMetadata: { email: cleanEmail, provider: 'supabase' }
      });

      return res.status(200).json({
        success: true,
        user: {
          id: data.user.id,
          email: data.user.email,
          name: data.user.user_metadata?.name || data.user.email.split('@')[0]
        },
        token: data.session?.access_token || generateAuthToken(data.user)
      });
    }

    // 2. Standalone / Local Enclave Mode with Real Local Verification
    const user = await localStore.findUserByEmail(cleanEmail);
    if (!user) {
      return res.status(401).json({
        success: false,
        error: 'Invalid email or password.'
      });
    }

    const isValid = verifyPassword(password, user.salt, user.password_hash);
    if (!isValid) {
      await recordAuditEvent({
        userId: user.id,
        eventType: 'AUTH_FAILURE',
        eventStatus: 'FAILURE',
        safeMetadata: { email: cleanEmail, reason: 'INVALID_PASSWORD' }
      });
      return res.status(401).json({
        success: false,
        error: 'Invalid email or password.'
      });
    }

    const token = generateAuthToken(user);

    await recordAuditEvent({
      userId: user.id,
      eventType: 'AUTH_LOGIN',
      eventStatus: 'SUCCESS',
      safeMetadata: { email: cleanEmail, provider: 'local' }
    });

    return res.status(200).json({
      success: true,
      user: {
        id: user.id,
        email: user.email,
        name: user.name || user.email.split('@')[0]
      },
      token
    });
  } catch (err) {
    console.error('Login error:', err);
    return res.status(500).json({
      success: false,
      error: 'Authentication failed. Please verify your credentials.'
    });
  }
}

export async function demoLogin(req, res) {
  if (process.env.DEMO_LOGIN_ENABLED !== 'true' || !process.env.DEMO_PASSWORD) {
    return res.status(503).json({
      success: false,
      error: 'Demo login is disabled or not configured.'
    });
  }

  if (!isConfigured) {
    const demoUser = await localStore.findUserByEmail('security.officer@privacloud.ai');
    if (demoUser && demoUser.password_updated_at && !verifyPassword(process.env.DEMO_PASSWORD, demoUser.salt, demoUser.password_hash)) {
      return res.status(401).json({
        success: false,
        error: 'The demo officer password was updated. Please sign in with your email and new password.'
      });
    }
  }

  req.body = {
    email: 'security.officer@privacloud.ai',
    password: process.env.DEMO_PASSWORD
  };
  return login(req, res);
}

/**
 * Step 1 of Forgot Password: Request recovery OTP (local mode) or recovery email link (Supabase mode)
 */
export async function forgotPassword(req, res) {
  try {
    const { email } = req.body;

    if (!email || typeof email !== 'string' || !EMAIL_REGEX.test(email.trim())) {
      return res.status(400).json({
        success: false,
        error: 'Please enter a valid email address.'
      });
    }

    const cleanEmail = email.trim().toLowerCase();

    // 1. Supabase Auth recovery email flow
    if (isConfigured && supabase) {
      const authClient = createSupabaseAuthClient();
      const frontendBase = process.env.FRONTEND_URL || 'http://localhost:5173';
      const { error } = await authClient.auth.resetPasswordForEmail(cleanEmail, {
        redirectTo: `${frontendBase}/login?mode=recovery`
      });

      if (error) {
        return res.status(400).json({
          success: false,
          error: error.message || 'Unable to send password recovery email.'
        });
      }

      await recordAuditEvent({
        userId: null,
        eventType: 'PASSWORD_RESET_REQUESTED',
        eventStatus: 'INFO',
        safeMetadata: { email: cleanEmail, provider: 'supabase' },
        recordPersonal: false
      });

      return res.status(200).json({
        success: true,
        mode: 'supabase_link',
        message: 'If an account exists for that email, Supabase recovery instructions have been sent to your inbox.'
      });
    }

    // 2. Local Enclave Mode: 6-digit OTP via emailService (with dev mock fallback when SMTP is absent)
    const user = await localStore.findUserByEmail(cleanEmail);
    if (!user) {
      await recordAuditEvent({
        userId: null,
        eventType: 'PASSWORD_RESET_FAILED',
        eventStatus: 'FAILURE',
        safeMetadata: { email: cleanEmail, reason: 'ACCOUNT_NOT_FOUND' },
        recordPersonal: false
      });
      return res.status(404).json({
        success: false,
        error: 'No vault account found with that email address.'
      });
    }

    const otp = generateOTP();
    const otpSalt = crypto.randomBytes(16).toString('hex');
    const otpHash = hashOTP(otp, otpSalt);
    const expiresMinutes = 10;
    const otpExpiresAt = new Date(Date.now() + expiresMinutes * 60 * 1000).toISOString();

    await localStore.updateUser(user.id, {
      reset_otp_hash: otpHash,
      reset_otp_salt: otpSalt,
      reset_otp_expires_at: otpExpiresAt,
      reset_otp_attempts: 0,
      reset_token_hash: null,
      reset_token_expires_at: null
    });

    const emailResult = await sendPasswordResetEmail({
      toEmail: user.email,
      userName: user.name || user.email.split('@')[0],
      otp,
      expiresMinutes
    });

    await recordAuditEvent({
      userId: user.id,
      eventType: 'PASSWORD_RESET_REQUESTED',
      eventStatus: emailResult.sent && !emailResult.mock ? 'SUCCESS' : 'WARNING',
      safeMetadata: { email: user.email, delivery: emailResult.mock ? 'mock' : 'smtp' }
    });

    if (!emailResult.sent || (process.env.NODE_ENV === 'production' && !isSmtpConfigured())) {
      return res.status(503).json({
        success: false,
        error: 'Email delivery is currently unavailable. Please verify SMTP settings or try again later.'
      });
    }

    return res.status(200).json({
      success: true,
      mode: 'otp',
      message: `A 6-digit password recovery code has been sent to ${user.email}.`,
      otp_expires_at: otpExpiresAt,
      ...(emailResult.mock && process.env.NODE_ENV !== 'production' ? { dev_otp: otp } : {})
    });
  } catch (err) {
    console.error('Forgot password error:', err);
    return res.status(500).json({
      success: false,
      error: 'Unable to process password recovery request.'
    });
  }
}

/**
 * Step 2 of Forgot Password (Local Mode): Verify 6-digit recovery OTP and issue short-lived reset token
 */
export async function verifyResetOtp(req, res) {
  try {
    const { email, otp } = req.body;

    if (!email || typeof email !== 'string' || !EMAIL_REGEX.test(email.trim())) {
      return res.status(400).json({
        success: false,
        error: 'A valid email address is required.'
      });
    }

    const cleanOtp = typeof otp === 'string' ? otp.trim() : '';
    if (!/^\d{6}$/.test(cleanOtp)) {
      return res.status(400).json({
        success: false,
        error: 'Please enter a valid 6-digit recovery code.'
      });
    }

    if (isConfigured && supabase) {
      return res.status(400).json({
        success: false,
        error: 'Supabase Auth uses email recovery links. Open the link sent to your inbox to reset your password.'
      });
    }

    const cleanEmail = email.trim().toLowerCase();
    const user = await localStore.findUserByEmail(cleanEmail);
    if (!user || !user.reset_otp_hash) {
      return res.status(400).json({
        success: false,
        error: 'No active password recovery request found. Please request a new code.'
      });
    }

    if ((user.reset_otp_attempts || 0) >= 5) {
      return res.status(429).json({
        success: false,
        error: 'Maximum recovery code attempts exceeded. Please request a new code.'
      });
    }

    if (!user.reset_otp_expires_at || new Date() > new Date(user.reset_otp_expires_at)) {
      return res.status(400).json({
        success: false,
        error: 'Recovery code has expired. Please request a new code.'
      });
    }

    const incomingHash = hashOTP(cleanOtp, user.reset_otp_salt || 'privacloud-otp-salt');
    if (!safeTimingEqualHex(incomingHash, user.reset_otp_hash)) {
      const nextAttempts = (user.reset_otp_attempts || 0) + 1;
      await localStore.updateUser(user.id, { reset_otp_attempts: nextAttempts });

      await recordAuditEvent({
        userId: user.id,
        eventType: 'PASSWORD_RESET_FAILED',
        eventStatus: 'FAILURE',
        safeMetadata: { email: cleanEmail, reason: 'INVALID_OTP', attempts: nextAttempts }
      });

      const remaining = Math.max(0, 5 - nextAttempts);
      return res.status(nextAttempts >= 5 ? 429 : 400).json({
        success: false,
        error: nextAttempts >= 5
          ? 'Maximum recovery code attempts exceeded. Please request a new code.'
          : `Invalid recovery code. ${remaining} attempt(s) remaining.`
      });
    }

    const resetToken = crypto.randomBytes(32).toString('hex');
    const resetTokenExpiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString();

    await localStore.updateUser(user.id, {
      reset_otp_hash: null,
      reset_otp_salt: null,
      reset_otp_expires_at: null,
      reset_otp_attempts: 0,
      reset_token_hash: hashToken(resetToken),
      reset_token_expires_at: resetTokenExpiresAt
    });

    return res.status(200).json({
      success: true,
      message: 'Recovery code verified. Please set your new password.',
      reset_token: resetToken,
      expires_at: resetTokenExpiresAt
    });
  } catch (err) {
    console.error('Verify reset OTP error:', err);
    return res.status(500).json({
      success: false,
      error: 'Failed to verify recovery code.'
    });
  }
}

/**
 * Step 3 of Forgot Password: Complete password reset using verified reset token (or OTP / Supabase recovery token)
 */
export async function resetPassword(req, res) {
  try {
    const email = req.body.email;
    const resetToken = req.body.reset_token || req.body.resetToken;
    const otp = req.body.otp;
    const newPassword = req.body.new_password ?? req.body.newPassword;
    const confirmPassword = req.body.confirm_password ?? req.body.confirmPassword;
    const accessToken = req.body.access_token || req.body.accessToken;

    const passwordErr = validatePasswordInput(newPassword, 'New password');
    if (passwordErr) {
      return res.status(400).json({
        success: false,
        error: passwordErr
      });
    }

    if (confirmPassword !== undefined && newPassword !== confirmPassword) {
      return res.status(400).json({
        success: false,
        error: 'New password and confirmation do not match.'
      });
    }

    // 1. Supabase Recovery Token Flow
    if (isConfigured && supabase) {
      if (!accessToken) {
        return res.status(400).json({
          success: false,
          error: 'Recovery session token is required. Please use the link from your recovery email.'
        });
      }

      const { data: { user }, error: userErr } = await supabase.auth.getUser(accessToken);
      if (userErr || !user) {
        return res.status(401).json({
          success: false,
          error: 'Recovery link is invalid or has expired.'
        });
      }

      if (process.env.SUPABASE_SERVICE_ROLE_KEY) {
        const { error: adminErr } = await supabase.auth.admin.updateUserById(user.id, {
          password: newPassword
        });
        if (adminErr) {
          return res.status(400).json({
            success: false,
            error: adminErr.message || 'Failed to update password.'
          });
        }
      } else {
        return res.status(400).json({
          success: false,
          error: 'Backend service-role key not configured for direct reset; complete update via Supabase client.'
        });
      }

      await recordAuditEvent({
        userId: user.id,
        eventType: 'PASSWORD_RESET_COMPLETED',
        eventStatus: 'SUCCESS',
        safeMetadata: { email: user.email, provider: 'supabase' }
      });

      return res.status(200).json({
        success: true,
        message: 'Your password has been reset successfully. You can now sign in with your new password.'
      });
    }

    // 2. Local Enclave Mode
    if (!email || typeof email !== 'string' || !EMAIL_REGEX.test(email.trim())) {
      return res.status(400).json({
        success: false,
        error: 'A valid email address is required.'
      });
    }

    const cleanEmail = email.trim().toLowerCase();
    const user = await localStore.findUserByEmail(cleanEmail);
    if (!user) {
      return res.status(404).json({
        success: false,
        error: 'No vault account found with that email address.'
      });
    }

    if (resetToken) {
      if (!user.reset_token_hash || !user.reset_token_expires_at) {
        return res.status(400).json({
          success: false,
          error: 'No verified recovery session found. Please request a new recovery code.'
        });
      }
      if (new Date() > new Date(user.reset_token_expires_at)) {
        return res.status(400).json({
          success: false,
          error: 'Recovery session expired. Please request a new recovery code.'
        });
      }
      const incomingTokenHash = hashToken(String(resetToken));
      if (!safeTimingEqualHex(incomingTokenHash, user.reset_token_hash)) {
        await recordAuditEvent({
          userId: user.id,
          eventType: 'PASSWORD_RESET_FAILED',
          eventStatus: 'FAILURE',
          safeMetadata: { email: cleanEmail, reason: 'INVALID_RESET_TOKEN' }
        });
        return res.status(403).json({
          success: false,
          error: 'Invalid password recovery token.'
        });
      }
    } else if (otp) {
      const cleanOtp = String(otp).trim();
      if (!/^\d{6}$/.test(cleanOtp)) {
        return res.status(400).json({
          success: false,
          error: 'Please enter a valid 6-digit recovery code.'
        });
      }
      if (!user.reset_otp_hash || !user.reset_otp_expires_at) {
        return res.status(400).json({
          success: false,
          error: 'No active recovery code found. Please request a new code.'
        });
      }
      if ((user.reset_otp_attempts || 0) >= 5) {
        return res.status(429).json({
          success: false,
          error: 'Maximum recovery code attempts exceeded. Please request a new code.'
        });
      }
      if (new Date() > new Date(user.reset_otp_expires_at)) {
        return res.status(400).json({
          success: false,
          error: 'Recovery code has expired. Please request a new code.'
        });
      }
      const incomingHash = hashOTP(cleanOtp, user.reset_otp_salt || 'privacloud-otp-salt');
      if (!safeTimingEqualHex(incomingHash, user.reset_otp_hash)) {
        const nextAttempts = (user.reset_otp_attempts || 0) + 1;
        await localStore.updateUser(user.id, { reset_otp_attempts: nextAttempts });
        await recordAuditEvent({
          userId: user.id,
          eventType: 'PASSWORD_RESET_FAILED',
          eventStatus: 'FAILURE',
          safeMetadata: { email: cleanEmail, reason: 'INVALID_OTP', attempts: nextAttempts }
        });
        return res.status(nextAttempts >= 5 ? 429 : 400).json({
          success: false,
          error: nextAttempts >= 5
            ? 'Maximum recovery code attempts exceeded. Please request a new code.'
            : `Invalid recovery code. ${Math.max(0, 5 - nextAttempts)} attempt(s) remaining.`
        });
      }
    } else {
      return res.status(400).json({
        success: false,
        error: 'Recovery verification token or 6-digit OTP is required.'
      });
    }

    const { salt, hash } = hashPassword(newPassword);
    await localStore.updateUser(user.id, {
      password_hash: hash,
      salt,
      token_version: (user.token_version || 0) + 1,
      password_updated_at: new Date().toISOString(),
      reset_otp_hash: null,
      reset_otp_salt: null,
      reset_otp_expires_at: null,
      reset_otp_attempts: 0,
      reset_token_hash: null,
      reset_token_expires_at: null
    });

    await recordAuditEvent({
      userId: user.id,
      eventType: 'PASSWORD_RESET_COMPLETED',
      eventStatus: 'SUCCESS',
      safeMetadata: { email: cleanEmail, provider: 'local' }
    });

    return res.status(200).json({
      success: true,
      message: 'Your password has been reset successfully. You can now sign in with your new password.'
    });
  } catch (err) {
    console.error('Reset password error:', err);
    return res.status(500).json({
      success: false,
      error: 'Failed to reset password. Please try again.'
    });
  }
}

/**
 * Authenticated Change Password
 */
export async function changePassword(req, res) {
  try {
    if (!req.user) {
      return res.status(401).json({ success: false, error: 'Unauthorized.' });
    }

    const currentPassword = req.body.current_password ?? req.body.currentPassword;
    const newPassword = req.body.new_password ?? req.body.newPassword;
    const confirmPassword = req.body.confirm_password ?? req.body.confirmPassword;

    if (!currentPassword || typeof currentPassword !== 'string') {
      return res.status(400).json({
        success: false,
        error: 'Current password is required.'
      });
    }

    const passwordErr = validatePasswordInput(newPassword, 'New password');
    if (passwordErr) {
      return res.status(400).json({
        success: false,
        error: passwordErr
      });
    }

    if (confirmPassword !== undefined && newPassword !== confirmPassword) {
      return res.status(400).json({
        success: false,
        error: 'New password and confirmation do not match.'
      });
    }

    if (currentPassword === newPassword) {
      return res.status(400).json({
        success: false,
        error: 'New password must be different from your current password.'
      });
    }

    // 1. Supabase Auth mode
    if (isConfigured && supabase) {
      const authClient = createSupabaseAuthClient();
      const { data: signInData, error: verifyErr } = await authClient.auth.signInWithPassword({
        email: req.user.email,
        password: currentPassword
      });

      if (verifyErr || !signInData?.user) {
        await recordAuditEvent({
          userId: req.user.id,
          eventType: 'PASSWORD_CHANGE_FAILED',
          eventStatus: 'FAILURE',
          safeMetadata: { email: req.user.email, reason: 'INVALID_CURRENT_PASSWORD' }
        });
        return res.status(401).json({
          success: false,
          error: 'Current password is incorrect.'
        });
      }

      const { data: updatedData, error: updateErr } = await authClient.auth.updateUser({
        password: newPassword
      });

      if (updateErr) {
        return res.status(400).json({
          success: false,
          error: updateErr.message || 'Failed to update password.'
        });
      }

      await recordAuditEvent({
        userId: req.user.id,
        eventType: 'PASSWORD_CHANGED',
        eventStatus: 'SUCCESS',
        safeMetadata: { email: req.user.email, provider: 'supabase' }
      });

      return res.status(200).json({
        success: true,
        message: 'Password updated successfully.',
        token: updatedData?.session?.access_token || signInData?.session?.access_token || null
      });
    }

    // 2. Local Enclave mode
    const user = await localStore.getUserById(req.user.id);
    if (!user) {
      return res.status(404).json({
        success: false,
        error: 'Account not found.'
      });
    }

    const isCurrentValid = verifyPassword(currentPassword, user.salt, user.password_hash);
    if (!isCurrentValid) {
      await recordAuditEvent({
        userId: user.id,
        eventType: 'PASSWORD_CHANGE_FAILED',
        eventStatus: 'FAILURE',
        safeMetadata: { email: user.email, reason: 'INVALID_CURRENT_PASSWORD' }
      });
      return res.status(401).json({
        success: false,
        error: 'Current password is incorrect.'
      });
    }

    const { salt, hash } = hashPassword(newPassword);
    const updatedUser = await localStore.updateUser(user.id, {
      password_hash: hash,
      salt,
      token_version: (user.token_version || 0) + 1,
      password_updated_at: new Date().toISOString(),
      reset_otp_hash: null,
      reset_otp_salt: null,
      reset_otp_expires_at: null,
      reset_otp_attempts: 0,
      reset_token_hash: null,
      reset_token_expires_at: null
    });

    const newToken = generateAuthToken(updatedUser);

    await recordAuditEvent({
      userId: user.id,
      eventType: 'PASSWORD_CHANGED',
      eventStatus: 'SUCCESS',
      safeMetadata: { email: user.email, provider: 'local' }
    });

    return res.status(200).json({
      success: true,
      message: 'Password updated successfully. Previous sessions have been invalidated.',
      token: newToken
    });
  } catch (err) {
    console.error('Change password error:', err);
    return res.status(500).json({
      success: false,
      error: 'Failed to change password. Please try again.'
    });
  }
}

/**
 * Return Authenticated User Info
 */
export async function me(req, res) {
  if (!req.user) {
    return res.status(401).json({ success: false, error: 'Unauthorized.' });
  }

  return res.json({
    success: true,
    user: {
      id: req.user.id,
      email: req.user.email,
      name: req.user.name || req.user.email?.split('@')[0]
    }
  });
}
