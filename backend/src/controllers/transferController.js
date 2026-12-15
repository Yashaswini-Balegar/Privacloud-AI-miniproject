import crypto from 'crypto';
import { isConfigured, supabase, STORAGE_BUCKET, localStore } from '../config/supabase.js';
import { hashToken, generateOTP, hashOTP } from '../utils/patterns.js';
import { isSmtpConfigured, sendOtpEmail } from '../services/emailService.js';
import { recordAuditEvent } from '../services/auditService.js';

/**
 * Public Transfer: Step 1 - Inspect shared link status
 */
export async function getTransferInfo(req, res) {
  try {
    const { token } = req.params;
    if (!token) return res.status(400).json({ success: false, error: 'Token missing' });

    const tokenHash = hashToken(token);
    let share = null;
    let file = null;

    if (isConfigured && supabase) {
      const { data, error } = await supabase
        .from('shares')
        .select('*, files(*)')
        .eq('token_hash', tokenHash)
        .maybeSingle();

      if (error) throw error;
      share = data;
      file = share?.files;
    } else {
      share = await localStore.getShareByTokenHash(tokenHash);
      if (share) file = await localStore.getFileById(share.file_id);
    }

    if (!share) {
      return res.status(404).json({ success: false, error: 'Invalid or non-existent share link.' });
    }

    // Check Revoked
    if (share.status === 'REVOKED') {
      return res.status(410).json({
        success: false,
        error: 'HTTP 410 Gone: This share link has been revoked by the sender.',
        code: 'SHARE_REVOKED'
      });
    }

    // Check Already Used
    if (share.status === 'USED') {
      return res.status(410).json({
        success: false,
        error: 'HTTP 410 Gone: This one-time document has already been accessed and consumed.',
        code: 'SHARE_ALREADY_USED',
        used_at: share.used_at
      });
    }

    // Check Expiration
    const now = new Date();
    const expiresAt = new Date(share.expires_at);
    if (now > expiresAt) {
      if (isConfigured && supabase) {
        await supabase.from('shares').update({ status: 'EXPIRED' }).eq('id', share.id);
      } else {
        await localStore.updateShare(share.id, { status: 'EXPIRED' });
      }

      await recordAuditEvent({
        userId: file?.user_id || null,
        fileId: share.file_id,
        shareId: share.id,
        eventType: 'LINK_EXPIRED',
        eventStatus: 'INFO',
        safeMetadata: { filename: file?.filename, expired_at: share.expires_at }
      });

      return res.status(410).json({
        success: false,
        error: 'HTTP 410 Gone: This secure share link has expired.',
        code: 'LINK_EXPIRED',
        expires_at: share.expires_at
      });
    }

    const remainingSeconds = Math.max(0, Math.floor((expiresAt.getTime() - now.getTime()) / 1000));

    // Mask authorized email hint (e.g. j***n@domain.com)
    const emailParts = share.authorized_email.split('@');
    const maskedEmailHint = emailParts[0].length <= 2 
      ? `${emailParts[0]}***@${emailParts[1]}`
      : `${emailParts[0][0]}***${emailParts[0].slice(-1)}@${emailParts[1]}`;

    return res.json({
      success: true,
      share: {
        filename: file?.filename || 'Document',
        risk_level: file?.risk_level || 'LOW',
        status: share.status,
        expires_at: share.expires_at,
        remaining_seconds: remainingSeconds,
        authorized_email_hint: maskedEmailHint,
        is_verified: share.status === 'VERIFIED'
      }
    });
  } catch (err) {
    console.error('Transfer info error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
}

/**
 * Public Transfer: Step 2 - Request 6-digit OTP
 */
export async function requestOtp(req, res) {
  try {
    const { token } = req.params;
    const { email } = req.body;

    if (!email) {
      return res.status(400).json({ success: false, error: 'Recipient email is required.' });
    }

    const tokenHash = hashToken(token);
    let share = null;
    let file = null;

    if (isConfigured && supabase) {
      const { data } = await supabase.from('shares').select('*, files(*)').eq('token_hash', tokenHash).maybeSingle();
      share = data;
      file = share?.files;
    } else {
      share = await localStore.getShareByTokenHash(tokenHash);
      if (share) file = await localStore.getFileById(share.file_id);
    }

    if (!share) return res.status(404).json({ success: false, error: 'Link not found.' });

    // Validate Status & Expiry
    if (['USED', 'REVOKED', 'EXPIRED'].includes(share.status) || new Date() > new Date(share.expires_at)) {
      return res.status(410).json({ success: false, error: 'This share link is no longer active.' });
    }

    // Validate Authorized Email Match
    if (email.trim().toLowerCase() !== share.authorized_email.toLowerCase()) {
      await recordAuditEvent({
        userId: file?.user_id || null,
        fileId: share.file_id,
        shareId: share.id,
        eventType: 'ACCESS_DENIED',
        eventStatus: 'FAILURE',
        safeMetadata: { filename: file?.filename, reason: 'EMAIL_MISMATCH' }
      });

      return res.status(403).json({
        success: false,
        error: 'Access Denied: You are not the authorized recipient of this document.'
      });
    }

    // Generate 6-digit OTP & 5-minute expiry
    const otp = generateOTP();
    const otpHash = hashOTP(otp);
    const otpExpiresAt = new Date(Date.now() + 5 * 60 * 1000);

    const updates = {
      otp_hash: otpHash,
      otp_expires_at: otpExpiresAt.toISOString(),
      otp_attempts: 0,
      status: 'OTP_PENDING',
      verified_at: null,
      otp_verification_hash: null,
      otp_verification_expires_at: null
    };

    if (isConfigured && supabase) {
      const { error } = await supabase.from('shares').update(updates).eq('id', share.id);
      if (error) throw error;
    } else {
      await localStore.updateShare(share.id, updates);
    }

    // Send email dispatch
    const emailResult = await sendOtpEmail({
      toEmail: share.authorized_email,
      otp,
      filename: file?.filename || 'Protected Document'
    });

    await recordAuditEvent({
      userId: file?.user_id || null,
      fileId: share.file_id,
      shareId: share.id,
      eventType: 'OTP_REQUESTED',
      eventStatus: emailResult.sent && !emailResult.mock ? 'SUCCESS' : 'WARNING',
      safeMetadata: { filename: file?.filename, recipient: share.authorized_email }
    });

    if (!emailResult.sent || ((isConfigured || process.env.NODE_ENV === 'production') && !isSmtpConfigured())) {
      return res.status(503).json({
        success: false,
        error: 'Email delivery is unavailable. Please try again later.'
      });
    }

    return res.json({
      success: true,
      message: `A 6-digit verification code has been dispatched to ${share.authorized_email}.`,
      otp_expires_at: otpExpiresAt.toISOString(),
      ...(emailResult.mock && !isConfigured && process.env.NODE_ENV !== 'production' ? { dev_otp: otp } : {})
    });
  } catch (err) {
    console.error('Request OTP error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
}

/**
 * Public Transfer: Step 3 - Verify 6-digit OTP
 */
export async function verifyOtp(req, res) {
  try {
    const { token } = req.params;
    const { email, otp } = req.body;

    if (!email || !otp) {
      return res.status(400).json({ success: false, error: 'Email and 6-digit OTP are required.' });
    }

    const tokenHash = hashToken(token);
    let share = null;
    let file = null;

    if (isConfigured && supabase) {
      const { data } = await supabase.from('shares').select('*, files(*)').eq('token_hash', tokenHash).maybeSingle();
      share = data;
      file = share?.files;
    } else {
      share = await localStore.getShareByTokenHash(tokenHash);
      if (share) file = await localStore.getFileById(share.file_id);
    }

    if (!share) return res.status(404).json({ success: false, error: 'Link not found.' });

    // Enforce limits and expiry
    if (['USED', 'REVOKED', 'EXPIRED'].includes(share.status) || new Date() > new Date(share.expires_at)) {
      return res.status(410).json({ success: false, error: 'This share link is no longer active.' });
    }

    if (email.trim().toLowerCase() !== share.authorized_email.toLowerCase()) {
      return res.status(403).json({ success: false, error: 'Unauthorized email.' });
    }

    if (share.status !== 'OTP_PENDING') {
      return res.status(409).json({ success: false, error: 'Request a current verification code before verifying.' });
    }

    if (!share.otp_expires_at || new Date() > new Date(share.otp_expires_at)) {
      return res.status(400).json({ success: false, error: 'OTP has expired. Please request a new code.' });
    }

    if (share.otp_attempts >= 5) {
      return res.status(429).json({ success: false, error: 'Maximum verification attempts exceeded. Please request a new OTP.' });
    }

    // Verify OTP Hash
    const incomingHash = hashOTP(otp.trim());
    if (incomingHash !== share.otp_hash) {
      const newAttempts = (share.otp_attempts || 0) + 1;

      if (isConfigured && supabase) {
        const { data, error } = await supabase
          .from('shares')
          .update({ otp_attempts: newAttempts })
          .eq('id', share.id)
          .eq('status', 'OTP_PENDING')
          .eq('otp_attempts', share.otp_attempts)
          .lt('otp_attempts', 5)
          .select('id')
          .maybeSingle();
        if (error) throw error;
        if (!data) {
          return res.status(429).json({ success: false, error: 'Maximum verification attempts exceeded. Please request a new OTP.' });
        }
      } else {
        const incremented = await localStore.incrementShareOtpAttempts(share.id, share.otp_attempts);
        if (!incremented) {
          return res.status(429).json({ success: false, error: 'Maximum verification attempts exceeded. Please request a new OTP.' });
        }
      }

      await recordAuditEvent({
        userId: file?.user_id || null,
        fileId: share.file_id,
        shareId: share.id,
        eventType: 'OTP_REJECTED',
        eventStatus: 'FAILURE',
        safeMetadata: { filename: file?.filename, attempts: newAttempts }
      });

      return res.status(400).json({
        success: false,
        error: `Invalid verification code. ${5 - newAttempts} attempts remaining.`
      });
    }

    const downloadToken = crypto.randomBytes(32).toString('hex');
    const downloadTokenExpiresAt = new Date(Math.min(
      Date.now() + 5 * 60 * 1000,
      new Date(share.expires_at).getTime()
    ));

    // Bind download authorization to the client that completed this OTP challenge.
    const updates = {
      status: 'VERIFIED',
      verified_at: new Date().toISOString(),
      otp_verification_hash: hashToken(downloadToken),
      otp_verification_expires_at: downloadTokenExpiresAt.toISOString()
    };

    if (isConfigured && supabase) {
      const { data, error } = await supabase
        .from('shares')
        .update(updates)
        .eq('id', share.id)
        .eq('status', 'OTP_PENDING')
        .eq('otp_hash', share.otp_hash)
        .eq('otp_attempts', share.otp_attempts)
        .lt('otp_attempts', 5)
        .gt('otp_expires_at', new Date().toISOString())
        .select('id')
        .maybeSingle();
      if (error) throw error;
      if (!data) {
        return res.status(409).json({ success: false, error: 'This verification code has already been used. Request a new code.' });
      }
    } else {
      const verified = await localStore.verifyShareOtp(
        share.id,
        share.otp_hash,
        share.otp_attempts,
        share.otp_expires_at,
        updates
      );
      if (!verified) {
        return res.status(409).json({ success: false, error: 'This verification code has already been used. Request a new code.' });
      }
    }

    await recordAuditEvent({
      userId: file?.user_id || null,
      fileId: share.file_id,
      shareId: share.id,
      eventType: 'OTP_VERIFIED',
      eventStatus: 'SUCCESS',
      safeMetadata: { filename: file?.filename, verified_recipient: share.authorized_email }
    });

    return res.json({
      success: true,
      message: 'Identity verified successfully. You may now download your protected document.',
      status: 'VERIFIED',
      download_token: downloadToken,
      download_token_expires_at: downloadTokenExpiresAt.toISOString()
    });
  } catch (err) {
    console.error('Verify OTP error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
}

/**
 * Public Transfer: Step 4 - Atomic One-Time Download
 * Consumes the share immediately; subsequent calls fail with HTTP 410.
 */
export async function downloadMaskedFile(req, res) {
  try {
    const { token } = req.params;
    const { email, download_token: downloadToken } = req.body;

    const tokenHash = hashToken(token);
    let share = null;
    let file = null;

    if (isConfigured && supabase) {
      const { data } = await supabase.from('shares').select('*, files(*)').eq('token_hash', tokenHash).maybeSingle();
      share = data;
      file = share?.files;
    } else {
      share = await localStore.getShareByTokenHash(tokenHash);
      if (share) file = await localStore.getFileById(share.file_id);
    }

    if (!share) return res.status(404).json({ success: false, error: 'Share link not found.' });

    // Enforce Single-Use Atomic Status
    if (share.status === 'USED') {
      return res.status(410).json({
        success: false,
        error: 'HTTP 410 Gone: This one-time document has already been downloaded and the link is now closed.',
        code: 'SHARE_ALREADY_USED'
      });
    }

    if (share.status !== 'VERIFIED') {
      return res.status(403).json({
        success: false,
        error: 'Access Denied: Recipient OTP verification is required before download.'
      });
    }

    if (!email || email.trim().toLowerCase() !== share.authorized_email.toLowerCase()) {
      return res.status(403).json({
        success: false,
        error: 'Access Denied: Authorized recipient email is required for download.'
      });
    }

    if (!downloadToken || !share.otp_verification_hash || !share.otp_verification_expires_at) {
      return res.status(403).json({
        success: false,
        error: 'Access Denied: Complete email OTP verification in this session before downloading.'
      });
    }

    const presentedTokenHash = hashToken(downloadToken);
    const expectedTokenHash = Buffer.from(share.otp_verification_hash, 'hex');
    const presentedTokenHashBuffer = Buffer.from(presentedTokenHash, 'hex');
    if (
      expectedTokenHash.length !== presentedTokenHashBuffer.length ||
      !crypto.timingSafeEqual(expectedTokenHash, presentedTokenHashBuffer)
    ) {
      return res.status(403).json({
        success: false,
        error: 'Access Denied: Complete email OTP verification in this session before downloading.'
      });
    }

    if (new Date() > new Date(share.otp_verification_expires_at)) {
      return res.status(403).json({
        success: false,
        error: 'OTP verification expired. Request a new code to continue.'
      });
    }

    if (new Date() > new Date(share.expires_at)) {
      return res.status(410).json({ success: false, error: 'HTTP 410 Gone: This share link has expired.' });
    }

    // Never expose unmasked sensitive original if masking is required
    if (file?.risk_level && file.risk_level !== 'NONE' && !file?.storage_path_masked) {
      return res.status(409).json({
        success: false,
        error: 'Protected masked copy is not available for this sensitive document.'
      });
    }

    // Atomically claim the share: mark status = 'USED'
    const usedAt = new Date().toISOString();
    if (isConfigured && supabase) {
      const { data: claimed, error: updateErr } = await supabase
        .from('shares')
        .update({ status: 'USED', used_at: usedAt })
        .eq('id', share.id)
        .eq('status', 'VERIFIED')
        .eq('otp_verification_hash', presentedTokenHash)
        .gt('otp_verification_expires_at', usedAt)
        .gt('expires_at', usedAt)
        .select('id')
        .maybeSingle();

      if (updateErr) throw updateErr;
      if (!claimed) {
        return res.status(410).json({
          success: false,
          error: 'HTTP 410 Gone: This one-time document has already been downloaded and the link is now closed.',
          code: 'SHARE_ALREADY_USED'
        });
      }
    } else {
      const claimed = await localStore.claimShareDownload({
        shareId: share.id,
        email: share.authorized_email,
        verificationHash: presentedTokenHash,
        now: usedAt
      });
      if (!claimed) {
        return res.status(410).json({
          success: false,
          error: 'HTTP 410 Gone: This one-time document has already been downloaded and the link is now closed.',
          code: 'SHARE_ALREADY_USED'
        });
      }
    }

    await recordAuditEvent({
      userId: file?.user_id || null,
      fileId: share.file_id,
      shareId: share.id,
      eventType: 'DOWNLOAD_COMPLETED',
      eventStatus: 'SUCCESS',
      safeMetadata: { filename: file?.filename, downloaded_by: share.authorized_email }
    });

    // Fetch the masked copy for sensitive files, or the clean original for files with no detected PII.
    const targetPath = file?.storage_path_masked || file?.storage_path_original;
    let fileBuffer = null;

    if (isConfigured && supabase) {
      const { data: blob, error: dlErr } = await supabase.storage.from(STORAGE_BUCKET).download(targetPath);
      if (dlErr) throw dlErr;
      const arr = await blob.arrayBuffer();
      fileBuffer = Buffer.from(arr);
    } else {
      const r = await localStore.downloadFile(targetPath);
      fileBuffer = r.data;
    }

    const isMasked = Boolean(file?.storage_path_masked);
    const mimeType = isMasked
      ? 'image/png'
      : ({ 'image/jpeg': 'image/jpeg', 'image/jpg': 'image/jpeg', 'image/png': 'image/png' }[file?.mime_type] || 'application/octet-stream');
    const sourceName = file?.filename || 'document';
    const extension = isMasked ? '.png' : (mimeType === 'image/jpeg' ? '.jpg' : mimeType === 'image/png' ? '.png' : '');
    const baseName = sourceName.replace(/\.[^/.]+$/, '').replace(/[^a-zA-Z0-9_-]/g, '_') || 'document';
    const safeFilename = `${isMasked ? 'masked-' : ''}${baseName}${extension}`;
    res.setHeader('Content-Type', mimeType);
    res.setHeader('Content-Disposition', `attachment; filename="${safeFilename}"`);
    return res.send(fileBuffer);
  } catch (err) {
    console.error('Download error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
}
