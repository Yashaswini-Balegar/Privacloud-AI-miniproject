import crypto from 'crypto';
import { isConfigured, supabase, localStore } from '../config/supabase.js';

export function getEventCategory(eventType) {
  switch (eventType) {
    case 'FILE_UPLOAD':
    case 'FILE_DELETE':
      return 'UPLOADS';
    case 'SCAN_COMPLETED':
    case 'MASK_CREATED':
      return 'SCANS';
    case 'SHARE_CREATED':
    case 'SHARE_REVOKED':
    case 'TRANSFER_VIEWED':
    case 'DOWNLOAD_COMPLETED':
    case 'LINK_EXPIRED':
      return 'SHARES';
    case 'OTP_REQUESTED':
    case 'OTP_VERIFIED':
    case 'OTP_REJECTED':
    case 'ACCESS_DENIED':
    case 'AUTH_SIGNUP':
    case 'AUTH_LOGIN':
    case 'AUTH_FAILURE':
    case 'PASSWORD_RESET_REQUESTED':
    case 'PASSWORD_RESET_COMPLETED':
    case 'PASSWORD_RESET_FAILED':
    case 'PASSWORD_CHANGED':
    case 'PASSWORD_CHANGE_FAILED':
      return 'AUTH';
    case 'AUDIT_EVENT_ARCHIVED':
    case 'AUDIT_EVENT_RESTORED':
    case 'AUDIT_EVENT_DELETED':
    case 'AUDIT_HISTORY_CLEARED':
    case 'AUDIT_EXPORTED':
      return 'ADMIN';
    default:
      return 'SECURITY';
  }
}

/**
 * Dual-Layer Audit Event Recorder:
 * - Always records immutable security evidence into Layer 2 (security_events).
 * - Optionally records a user-manageable copy into Layer 1 (personal_activity_history).
 */
export async function recordAuditEvent({
  userId = null,
  fileId = null,
  shareId = null,
  eventType,
  eventStatus = 'INFO',
  safeMetadata = {},
  recordPersonal = true
}) {
  const createdAt = new Date().toISOString();
  const category = getEventCategory(eventType);
  const layer2Id = crypto.randomUUID();
  const layer1Id = crypto.randomUUID();

  if (isConfigured && supabase) {
    const { error: securityError } = await supabase.from('security_events').insert([{
      id: layer2Id,
      user_id: userId,
      file_id: fileId,
      share_id: shareId,
      event_type: eventType,
      event_status: eventStatus,
      safe_metadata: safeMetadata,
      created_at: createdAt
    }]);
    if (securityError) throw securityError;

    if (recordPersonal && userId) {
      const { error: personalError } = await supabase.from('personal_activity_history').insert([{
        id: layer1Id,
        user_id: userId,
        source_event_id: layer2Id,
        file_id: fileId,
        share_id: shareId,
        event_type: eventType,
        event_category: category,
        event_status: eventStatus,
        safe_metadata: safeMetadata,
        is_archived: false,
        created_at: createdAt
      }]);
      if (personalError) throw personalError;
    }

    return { layer2Id, layer1Id: recordPersonal && userId ? layer1Id : null };
  }

  await localStore.recordSecurityEvent({
    id: layer2Id,
    user_id: userId,
    file_id: fileId,
    share_id: shareId,
    event_type: eventType,
    event_category: category,
    event_status: eventStatus,
    safe_metadata: safeMetadata,
    created_at: createdAt
  });

  if (recordPersonal && userId) {
    await localStore.recordPersonalActivity({
      id: layer1Id,
      source_event_id: layer2Id,
      user_id: userId,
      file_id: fileId,
      share_id: shareId,
      event_type: eventType,
      event_category: category,
      event_status: eventStatus,
      safe_metadata: safeMetadata,
      created_at: createdAt
    });
  }

  return { layer2Id, layer1Id: recordPersonal && userId ? layer1Id : null };
}

export function formatMetadataSummary(safeMetadata = {}) {
  const entries = Object.entries(safeMetadata || {});
  if (entries.length === 0) return '-';
  return entries.map(([k, v]) => `${k}=${typeof v === 'object' ? JSON.stringify(v) : String(v)}`).join('; ');
}

function escapeCsvCell(value) {
  let str = String(value ?? '');
  if (/^[\t\r\n ]*[=+\-@]/.test(str)) str = `'${str}`;
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function generateCsvReport(activities = []) {
  const headers = ['Event ID', 'Timestamp (ISO)', 'Category', 'Event Type', 'Status', 'Archived', 'Details'];
  const rows = activities.map((evt) => [
    evt.id,
    evt.created_at,
    evt.event_category || getEventCategory(evt.event_type),
    evt.event_type,
    evt.event_status,
    evt.is_archived ? 'Yes' : 'No',
    formatMetadataSummary(evt.safe_metadata)
  ].map(escapeCsvCell).join(','));

  return [headers.join(','), ...rows].join('\r\n');
}

function escapePdfText(str) {
  return String(str ?? '')
    .replace(/[^\x20-\x7E]/g, '?')
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)');
}

function wrapText(text, maxChars = 88) {
  const clean = String(text ?? '').replace(/\s+/g, ' ').trim();
  if (!clean) return ['-'];
  const lines = [];
  let remaining = clean;
  while (remaining.length > maxChars) {
    let splitIdx = remaining.lastIndexOf(' ', maxChars);
    if (splitIdx <= 0) splitIdx = maxChars;
    lines.push(remaining.slice(0, splitIdx));
    remaining = remaining.slice(splitIdx).trim();
  }
  if (remaining) lines.push(remaining);
  return lines;
}

/**
 * Generates a standards-compliant multi-page PDF buffer using native PDF 1.4 primitives.
 */
export function generatePdfReport(activities = [], { userEmail = 'user', scopeLabel = 'Active' } = {}) {
  const exportedAt = new Date().toISOString();
  const pageLinesList = [];
  let currentLines = [];

  const pushHeader = () => {
    currentLines.push({ font: 'F2', size: 14, text: 'PRIVACLOUD AI - Personal Activity History Report' });
    currentLines.push({ font: 'F1', size: 9, text: `Account: ${userEmail}   |   Scope: ${scopeLabel}   |   Records: ${activities.length}` });
    currentLines.push({ font: 'F1', size: 9, text: `Generated: ${exportedAt}` });
    currentLines.push({ font: 'F1', size: 9, text: '---------------------------------------------------------------------------------------------' });
  };

  pushHeader();

  if (activities.length === 0) {
    currentLines.push({ font: 'F1', size: 10, text: 'No personal activity records matched the selected filter.' });
  } else {
    for (let i = 0; i < activities.length; i++) {
      const evt = activities[i];
      const category = evt.event_category || getEventCategory(evt.event_type);
      const statusText = evt.is_archived ? `${evt.event_status} (ARCHIVED)` : evt.event_status;
      const headerLine = `${i + 1}. [${evt.created_at}] ${evt.event_type} (${category}) - ${statusText}`;
      const detailLines = wrapText(`Details: ${formatMetadataSummary(evt.safe_metadata)}`, 88);

      const neededLines = 1 + detailLines.length + 1;
      if (currentLines.length + neededLines > 46) {
        pageLinesList.push(currentLines);
        currentLines = [];
        pushHeader();
      }

      currentLines.push({ font: 'F2', size: 9, text: headerLine });
      for (const dl of detailLines) {
        currentLines.push({ font: 'F1', size: 8.5, text: `   ${dl}` });
      }
      currentLines.push({ font: 'F1', size: 6, text: '' });
    }
  }

  if (currentLines.length > 0) {
    pageLinesList.push(currentLines);
  }

  // Build PDF object table
  // 1: Catalog, 2: Pages, 3: Helvetica (/F1), 4: Helvetica-Bold (/F2), then per page: contentStream + Page
  const objects = [];
  const pageIds = [];

  objects[1] = '<< /Type /Catalog /Pages 2 0 R >>';
  objects[3] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>';
  objects[4] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>';

  let nextId = 5;
  for (let p = 0; p < pageLinesList.length; p++) {
    const lines = pageLinesList[p];
    const streamCommands = ['BT'];
    let y = 760;
    for (const line of lines) {
      if (line.text) {
        streamCommands.push(`/${line.font} ${line.size} Tf`);
        streamCommands.push(`1 0 0 1 42 ${y} Tm`);
        streamCommands.push(`(${escapePdfText(line.text)}) Tj`);
      }
      y -= line.size >= 14 ? 20 : line.size <= 6 ? 6 : 13;
    }
    streamCommands.push(`/F1 8 Tf 1 0 0 1 42 28 Tm (Page ${p + 1} of ${pageLinesList.length} - Privacloud AI Dual-Layer Audit System) Tj`);
    streamCommands.push('ET');
    const streamBody = streamCommands.join('\n');

    const contentId = nextId++;
    const pageId = nextId++;
    pageIds.push(pageId);

    objects[contentId] = `<< /Length ${Buffer.byteLength(streamBody, 'utf8')} >>\nstream\n${streamBody}\nendstream`;
    objects[pageId] = `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${contentId} 0 R >>`;
  }

  objects[2] = `<< /Type /Pages /Kids [${pageIds.map(id => `${id} 0 R`).join(' ')}] /Count ${pageIds.length} >>`;

  let pdf = '%PDF-1.4\n';
  const offsets = [0];
  for (let id = 1; id < objects.length; id++) {
    offsets[id] = Buffer.byteLength(pdf, 'utf8');
    pdf += `${id} 0 obj\n${objects[id]}\nendobj\n`;
  }

  const xrefOffset = Buffer.byteLength(pdf, 'utf8');
  pdf += `xref\n0 ${objects.length}\n`;
  pdf += '0000000000 65535 f \n';
  for (let id = 1; id < objects.length; id++) {
    pdf += `${String(offsets[id]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;

  return Buffer.from(pdf, 'utf8');
}
