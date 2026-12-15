import { generateShareToken, hashToken, calculateExpiry } from '../utils/patterns.js';
import { isConfigured, supabase, localStore } from '../config/supabase.js';
import { recordAuditEvent } from './auditService.js';
import crypto from 'crypto';

/**
 * Secure Sharing Service
 * Manages cryptographically random tokens, server-enforced TTL, and access tracking.
 */
export async function createShareLink(fileId, riskLevel, authorizedEmail) {
  if (!authorizedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(authorizedEmail.trim())) {
    throw new Error('A valid authorized recipient email address is required.');
  }

  let file;
  if (isConfigured && supabase) {
    const { data, error } = await supabase
      .from('files')
      .select('id, user_id, filename, risk_level')
      .eq('id', fileId)
      .maybeSingle();
    if (error) throw error;
    file = data;
  } else {
    file = await localStore.getFileById(fileId);
  }

  if (!file) throw new Error('File not found.');

  // 1. Generate 256-bit secure random token
  const rawToken = generateShareToken();
  const tokenHash = hashToken(rawToken);

  // 2. Compute risk-based expiration
  const { ttlMinutes, expiresAt } = calculateExpiry(riskLevel);

  const shareRecord = {
    id: crypto.randomUUID(),
    file_id: fileId,
    token_hash: tokenHash,
    authorized_email: authorizedEmail.trim().toLowerCase(),
    otp_hash: null,
    otp_expires_at: null,
    otp_attempts: 0,
    otp_verification_hash: null,
    otp_verification_expires_at: null,
    expires_at: expiresAt.toISOString(),
    status: 'CREATED',
    verified_at: null,
    used_at: null,
    created_at: new Date().toISOString()
  };

  if (isConfigured && supabase) {
    const { error } = await supabase
      .from('shares')
      .insert([shareRecord]);
    if (error) throw error;
  } else {
    await localStore.createShare(shareRecord);
  }

  await recordAuditEvent({
    userId: file.user_id,
    fileId,
    shareId: shareRecord.id,
    eventType: 'SHARE_CREATED',
    eventStatus: 'SUCCESS',
    safeMetadata: { filename: file.filename, recipient: shareRecord.authorized_email }
  });

  return {
    rawToken,
    shareId: shareRecord.id,
    expiresAt: expiresAt.toISOString(),
    ttlMinutes
  };
}

/**
 * Validates a share token and enforces server-side expiration.
 * Returns HTTP 410 error if expired.
 */
export async function validateShareToken(rawToken) {
  if (!rawToken) {
    const err = new Error('Token is missing');
    err.status = 400;
    throw err;
  }

  const tokenHash = hashToken(rawToken);
  let share = null;

  if (isConfigured && supabase) {
    const { data, error } = await supabase
      .from('shares')
      .select(`
        *,
        files (
          id,
          user_id,
          filename,
          mime_type,
          size_bytes,
          storage_path_original,
          storage_path_masked,
          risk_level
        )
      `)
      .eq('token_hash', tokenHash)
      .maybeSingle();

    if (error) throw error;
    share = data;
  } else {
    const rawShare = await localStore.getShareByTokenHash(tokenHash);
    if (rawShare) {
      const file = await localStore.getFileById(rawShare.file_id);
      share = {
        ...rawShare,
        files: file
      };
    }
  }

  if (!share) {
    const err = new Error('Invalid or non-existent share link');
    err.status = 404;
    throw err;
  }

  if (['REVOKED', 'USED', 'EXPIRED'].includes(share.status)) {
    const err = new Error('This secure share link is no longer active.');
    err.status = 410;
    err.code = share.status === 'USED' ? 'SHARE_ALREADY_USED' : `SHARE_${share.status}`;
    throw err;
  }

  // Enforce server-side expiration
  const now = new Date();
  const expiresAt = new Date(share.expires_at);

  if (now > expiresAt) {
    if (isConfigured && supabase) {
      const { error } = await supabase.from('shares').update({ status: 'EXPIRED' }).eq('id', share.id);
      if (error) throw error;
    } else {
      await localStore.updateShare(share.id, { status: 'EXPIRED' });
    }

    await recordEvent(share.id, 'EXPIRED_ATTEMPT');
    
    const err = new Error('This secure share link has expired and is no longer accessible');
    err.status = 410; // HTTP 410 Gone as specified
    err.code = 'LINK_EXPIRED';
    err.expiresAt = share.expires_at;
    throw err;
  }

  return share;
}

/**
 * Records an access event (VIEW / DOWNLOAD / EXPIRED_ATTEMPT)
 */
export async function recordEvent(shareId, eventType) {
  const mappedEvents = {
    VIEW: { eventType: 'TRANSFER_VIEWED', eventStatus: 'INFO' },
    DOWNLOAD: { eventType: 'DOWNLOAD_COMPLETED', eventStatus: 'SUCCESS' },
    EXPIRED_ATTEMPT: { eventType: 'LINK_EXPIRED', eventStatus: 'WARNING' }
  };
  const event = mappedEvents[eventType];
  if (!event) throw new Error(`Unsupported share event type: ${eventType}`);

  let share;
  let file;
  if (isConfigured && supabase) {
    const { data, error } = await supabase
      .from('shares')
      .select('id, file_id, files(user_id, filename)')
      .eq('id', shareId)
      .maybeSingle();
    if (error) throw error;
    share = data;
    file = share?.files;
  } else {
    share = (await localStore.getAllShares()).find(item => item.id === shareId);
    if (share) file = await localStore.getFileById(share.file_id);
  }

  if (!share) throw new Error('Share event references an unknown share.');

  await recordAuditEvent({
    userId: file?.user_id || null,
    fileId: share.file_id,
    shareId,
    eventType: event.eventType,
    eventStatus: event.eventStatus,
    safeMetadata: { filename: file?.filename, source: 'secure_share' }
  });
}
