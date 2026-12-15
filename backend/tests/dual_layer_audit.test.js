import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import crypto from 'crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { hashToken } from '../src/utils/patterns.js';

const isolatedStoreDir = fs.mkdtempSync(path.join(os.tmpdir(), 'privacloud-audit-test-'));
process.env.PRIVACLOUD_LOCAL_STORAGE_DIR = isolatedStoreDir;
process.env.PRIVACLOUD_DISABLE_SMTP = 'true';
if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
  process.env.JWT_SECRET = 'test-jwt-secret-key-for-isolated-regression-suite-0123456789';
}
const [{ default: app }, { localStore }, { generateCsvReport }] = await Promise.all([
  import('../src/app.js'),
  import('../src/config/supabase.js'),
  import('../src/services/auditService.js')
]);
let server;
let baseUrl;

before(async () => {
  server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address();
  baseUrl = `http://127.0.0.1:${addr.port}`;
});

after(async () => {
  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }
  fs.rmSync(isolatedStoreDir, { recursive: true, force: true });
});

async function apiJson(path, { method = 'GET', token, body, headers = {} } = {}) {
  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers: {
      ...(body ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...headers
    },
    body: body ? JSON.stringify(body) : undefined
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, headers: res.headers, data };
}

describe('PRIVACLOUD AI — Dual-Layer Audit Trail, User Isolation & Security Regression Suite', () => {
  const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
  const suffix = crypto.randomBytes(4).toString('hex');
  const userA = { email: `usera.${suffix}@privacloud-test.local`, password: 'UserAPass123!', id: null, token: null };
  const userB = { email: `userb.${suffix}@privacloud-test.local`, password: 'UserBPass123!', id: null, token: null };

  let fileAId = null;
  let fileBId = null;
  let maskedFileBuffer = null;
  let cleanJpegBuffer = null;
  let shareAId = null;
  let shareAToken = null;

  test('CSV export neutralizes spreadsheet formula cells', () => {
    const csv = generateCsvReport([{
      id: 'event-1',
      created_at: new Date().toISOString(),
      event_type: '=HYPERLINK("https://example.invalid")',
      event_status: 'SUCCESS',
      safe_metadata: {}
    }]);
    assert.ok(csv.includes("'=HYPERLINK"));
  });

  test('CORS allows local/configured frontends and denies unconfigured browser origins', async () => {
    const allowed = await fetch(`${baseUrl}/health`, {
      headers: { Origin: 'http://localhost:5173' }
    });
    assert.strictEqual(allowed.headers.get('access-control-allow-origin'), 'http://localhost:5173');

    const denied = await fetch(`${baseUrl}/health`, {
      headers: { Origin: 'https://untrusted.example' }
    });
    assert.strictEqual(denied.headers.get('access-control-allow-origin'), null);
  });

  test('1. Register two distinct accounts (User A & User B) and verify AUTH_SIGNUP recorded in both layers', async () => {
    const resA = await apiJson('/api/auth/signup', {
      method: 'POST',
      body: { email: userA.email, password: userA.password, name: 'User A' }
    });
    assert.strictEqual(resA.status, 201);
    assert.ok(resA.data.token);
    userA.id = resA.data.user.id;
    userA.token = resA.data.token;

    const resB = await apiJson('/api/auth/signup', {
      method: 'POST',
      body: { email: userB.email, password: userB.password, name: 'User B' }
    });
    assert.strictEqual(resB.status, 201);
    assert.ok(resB.data.token);
    userB.id = resB.data.user.id;
    userB.token = resB.data.token;

    const persA = await apiJson('/api/audit/personal?archived=false', { token: userA.token });
    assert.strictEqual(persA.status, 200);
    assert.ok(persA.data.activities.some(e => e.event_type === 'AUTH_SIGNUP'));

    const protA = await apiJson('/api/audit/protected', { token: userA.token });
    assert.strictEqual(protA.status, 200);
    assert.ok(protA.data.events.some(e => e.event_type === 'AUTH_SIGNUP'));
  });

  test('2. Security: x-demo-user-id impersonation header bypass is strictly rejected (HTTP 401)', async () => {
    const bypassAttempt = await apiJson('/api/files', {
      headers: { 'x-demo-user-id': userA.id }
    });
    assert.strictEqual(bypassAttempt.status, 401, 'Unauthenticated x-demo-user-id header must be rejected');

    const queryBypass = await apiJson(`/api/audit/personal?demoUserId=${encodeURIComponent(userA.id)}`);
    assert.strictEqual(queryBypass.status, 401, 'Unauthenticated demoUserId query param must be rejected');

    const queryTokenBypass = await apiJson(`/api/audit/personal?token=${encodeURIComponent(userA.token)}`);
    assert.strictEqual(queryTokenBypass.status, 401, 'Session tokens in URLs must be rejected');
  });

  test('3. Upload & scan files for User A and User B, verify storage/preview isolation', async () => {
    const invalidForm = new FormData();
    invalidForm.append('file', new Blob(['not a supported image'], { type: 'application/pdf' }), 'unsupported.pdf');
    const invalidUpload = await fetch(`${baseUrl}/api/upload`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${userA.token}` },
      body: invalidForm
    });
    assert.strictEqual(invalidUpload.status, 400, 'Unsupported formats must be rejected as a client validation error');

    const oversizedForm = new FormData();
    oversizedForm.append('file', new Blob([Buffer.alloc(26 * 1024 * 1024)], { type: 'image/png' }), 'oversized.png');
    const oversizedUpload = await fetch(`${baseUrl}/api/upload`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${userA.token}` },
      body: oversizedForm
    });
    assert.strictEqual(oversizedUpload.status, 400, 'Oversized files must be rejected as a client validation error');

    cleanJpegBuffer = await sharp({
      create: { width: 120, height: 80, channels: 3, background: { r: 245, g: 245, b: 245 } }
    }).jpeg().toBuffer();
    const sensitiveImage = fs.readFileSync(path.join(projectRoot, 'sample-data', 'sample_identity_high_risk.png'));

    const formA = new FormData();
    formA.append('file', new Blob([sensitiveImage], { type: 'image/png' }), 'userA-doc.png');
    const upA = await fetch(`${baseUrl}/api/upload`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${userA.token}` },
      body: formA
    });
    assert.strictEqual(upA.status, 201);
    const upAData = await upA.json();
    fileAId = upAData.file.id;

    const scanA = await apiJson(`/api/scan/${fileAId}`, {
      method: 'POST',
      token: userA.token
    });
    assert.strictEqual(scanA.status, 200);
    assert.strictEqual(scanA.data.scan.risk_level, 'HIGH');
    assert.strictEqual(scanA.data.scan.masking_status, 'MASKED');
    assert.ok(scanA.data.scan.ocr_confidence >= 0 && scanA.data.scan.ocr_confidence <= 100);
    assert.strictEqual(scanA.data.file.ocr_confidence, scanA.data.scan.ocr_confidence);
    assert.ok(scanA.data.file.storage_path_masked);

    const listedA = await apiJson('/api/files', { token: userA.token });
    assert.strictEqual(listedA.status, 200);
    assert.ok(listedA.data.files.some(file => file.id === fileAId));
    assert.strictEqual(listedA.data.quota.used_bytes, sensitiveImage.length);

    const formB = new FormData();
    formB.append('file', new Blob([cleanJpegBuffer], { type: 'image/jpeg' }), 'userB-doc.jpg');
    const upB = await fetch(`${baseUrl}/api/upload`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${userB.token}` },
      body: formB
    });
    assert.strictEqual(upB.status, 201);
    const upBData = await upB.json();
    fileBId = upBData.file.id;

    const scanB = await apiJson(`/api/scan/${fileBId}`, { method: 'POST', token: userB.token });
    assert.strictEqual(scanB.status, 200);
    assert.strictEqual(scanB.data.scan.risk_level, 'NONE');
    assert.strictEqual(scanB.data.scan.has_masked_copy, false);

    const originalA = await fetch(`${baseUrl}/api/scan/${fileAId}/original`, {
      headers: { Authorization: `Bearer ${userA.token}` }
    });
    const originalBuffer = Buffer.from(await originalA.arrayBuffer());
    assert.deepStrictEqual(originalBuffer, sensitiveImage, "Scanning must preserve the user's original image");

    const maskedA = await fetch(`${baseUrl}/api/scan/${fileAId}/masked`, {
      headers: { Authorization: `Bearer ${userA.token}` }
    });
    assert.strictEqual(maskedA.status, 200);
    maskedFileBuffer = Buffer.from(await maskedA.arrayBuffer());
    assert.notDeepStrictEqual(maskedFileBuffer, sensitiveImage, 'The masked preview must be a separate processed copy');

    const cleanMaskedPreview = await fetch(`${baseUrl}/api/scan/${fileBId}/masked`, {
      headers: { Authorization: `Bearer ${userB.token}` }
    });
    assert.strictEqual(cleanMaskedPreview.status, 200);
    assert.match(cleanMaskedPreview.headers.get('content-type') || '', /image\/jpeg/);
    assert.deepStrictEqual(Buffer.from(await cleanMaskedPreview.arrayBuffer()), cleanJpegBuffer);

    // Cross-user preview access must fail with 403/404
    const crossMasked = await fetch(`${baseUrl}/api/scan/${fileAId}/masked`, {
      headers: { Authorization: `Bearer ${userB.token}` }
    });
    assert.strictEqual(crossMasked.status, 403, 'User B must NOT access User A masked/clean preview');

    const crossOrig = await fetch(`${baseUrl}/api/scan/${fileAId}/original`, {
      headers: { Authorization: `Bearer ${userB.token}` }
    });
    assert.strictEqual(crossOrig.status, 403, 'User B must NOT access User A original preview');
  });

  test('4. User A creates a share; User B cannot revoke it; OTP flow logs to User A audit layers', async () => {
    const shareRes = await apiJson(`/api/share/${fileAId}`, {
      method: 'POST',
      token: userA.token,
      body: { recipient_email: 'recipient@example.com' }
    });
    assert.strictEqual(shareRes.status, 201);
    shareAId = shareRes.data.share.id;
    shareAToken = shareRes.data.share.token;

    // User B tries to revoke User A share
    const badRevoke = await apiJson(`/api/share/${shareAId}/revoke`, {
      method: 'POST',
      token: userB.token
    });
    assert.strictEqual(badRevoke.status, 404, 'User B must not be able to revoke User A share');

    const capturedLogs = [];
    const originalConsoleLog = console.log;
    let transferInfo;
    console.log = (...args) => capturedLogs.push(args.join(' '));
    try {
      transferInfo = await apiJson(`/api/transfer/${shareAToken}`);
    } finally {
      console.log = originalConsoleLog;
    }
    assert.strictEqual(transferInfo.status, 200);
    assert.ok(capturedLogs.some(line => line.includes('/api/transfer/[redacted]')));
    assert.ok(capturedLogs.every(line => !line.includes(shareAToken)), 'Transfer tokens must not appear in request logs');

    // Wrong email on public transfer
    const wrongOtpReq = await apiJson(`/api/transfer/${shareAToken}/request-otp`, {
      method: 'POST',
      body: { email: 'intruder@evil.com' }
    });
    assert.strictEqual(wrongOtpReq.status, 403);

    const otpReq = await apiJson(`/api/transfer/${shareAToken}/request-otp`, {
      method: 'POST',
      body: { email: 'recipient@example.com' }
    });
    assert.strictEqual(otpReq.status, 200);
    assert.ok(otpReq.data.dev_otp);

    const invalidOtp = await apiJson(`/api/transfer/${shareAToken}/verify-otp`, {
      method: 'POST',
      body: { email: 'recipient@example.com', otp: '000000' }
    });
    assert.strictEqual(invalidOtp.status, 400);

    const storedShare = await localStore.getShareByTokenHash(hashToken(shareAToken));
    await localStore.updateShare(storedShare.id, {
      otp_expires_at: new Date(Date.now() - 1000).toISOString()
    });
    const expiredOtp = await apiJson(`/api/transfer/${shareAToken}/verify-otp`, {
      method: 'POST',
      body: { email: 'recipient@example.com', otp: otpReq.data.dev_otp }
    });
    assert.strictEqual(expiredOtp.status, 400);

    const freshOtp = await apiJson(`/api/transfer/${shareAToken}/request-otp`, {
      method: 'POST',
      body: { email: 'recipient@example.com' }
    });
    assert.strictEqual(freshOtp.status, 200);

    const verified = await apiJson(`/api/transfer/${shareAToken}/verify-otp`, {
      method: 'POST',
      body: { email: 'recipient@example.com', otp: freshOtp.data.dev_otp }
    });
    assert.strictEqual(verified.status, 200);
    assert.ok(verified.data.download_token);

    const withoutOtpProof = await apiJson(`/api/transfer/${shareAToken}/download`, {
      method: 'POST',
      body: { email: 'recipient@example.com' }
    });
    assert.strictEqual(withoutOtpProof.status, 403, 'Email and link alone must not authorize a download');

    const download = await fetch(`${baseUrl}/api/transfer/${shareAToken}/download`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'recipient@example.com',
        download_token: verified.data.download_token
      })
    });
    assert.strictEqual(download.status, 200);
    assert.match(download.headers.get('content-type') || '', /image\/png/);
    assert.deepStrictEqual(
      Buffer.from(await download.arrayBuffer()),
      maskedFileBuffer,
      'Share download must return the masked copy, never the preserved original'
    );

    const cleanShareRes = await apiJson(`/api/share/${fileBId}`, {
      method: 'POST',
      token: userB.token,
      body: { recipient_email: 'clean-recipient@example.com' }
    });
    assert.strictEqual(cleanShareRes.status, 201);
    const cleanShareToken = cleanShareRes.data.share.token;
    const cleanOtpReq = await apiJson(`/api/transfer/${cleanShareToken}/request-otp`, {
      method: 'POST',
      body: { email: 'clean-recipient@example.com' }
    });
    assert.strictEqual(cleanOtpReq.status, 200);
    const cleanVerified = await apiJson(`/api/transfer/${cleanShareToken}/verify-otp`, {
      method: 'POST',
      body: { email: 'clean-recipient@example.com', otp: cleanOtpReq.data.dev_otp }
    });
    assert.strictEqual(cleanVerified.status, 200);
    const cleanDownload = await fetch(`${baseUrl}/api/transfer/${cleanShareToken}/download`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'clean-recipient@example.com',
        download_token: cleanVerified.data.download_token
      })
    });
    assert.strictEqual(cleanDownload.status, 200);
    assert.match(cleanDownload.headers.get('content-type') || '', /image\/jpeg/);
    assert.ok(cleanDownload.headers.get('content-disposition')?.includes('filename="userB-doc.jpg"'));
    assert.deepStrictEqual(Buffer.from(await cleanDownload.arrayBuffer()), cleanJpegBuffer);

    const repeatedDownload = await apiJson(`/api/transfer/${shareAToken}/download`, {
      method: 'POST',
      body: {
        email: 'recipient@example.com',
        download_token: verified.data.download_token
      }
    });
    assert.strictEqual(repeatedDownload.status, 410, 'A verified download credential must remain single-use');

    const expiredShareRes = await apiJson(`/api/share/${fileAId}`, {
      method: 'POST',
      token: userA.token,
      body: { recipient_email: 'expired-recipient@example.com' }
    });
    assert.strictEqual(expiredShareRes.status, 201);
    const expiredShareToken = expiredShareRes.data.share.token;
    const expiredShare = await localStore.getShareByTokenHash(hashToken(expiredShareToken));
    await localStore.updateShare(expiredShare.id, { expires_at: new Date(Date.now() - 1000).toISOString() });
    const expiredInfo = await apiJson(`/api/transfer/${expiredShareToken}`);
    assert.strictEqual(expiredInfo.status, 410, 'Expired transfer links must return HTTP 410');
  });

  test('5. Layer 1 Personal Activity: Archive, View Archived, Restore, and User Isolation', async () => {
    const listA = await apiJson('/api/audit/personal?archived=false', { token: userA.token });
    assert.strictEqual(listA.status, 200);
    assert.ok(listA.data.activities.length >= 3);
    // Ensure User A does NOT see User B events
    assert.ok(listA.data.activities.every(e => e.user_id === userA.id));

    const targetEventId = listA.data.activities[0].id;

    // User B cannot archive User A's event
    const crossArchive = await apiJson(`/api/audit/personal/${targetEventId}/archive`, {
      method: 'PATCH',
      token: userB.token
    });
    assert.strictEqual(crossArchive.status, 404);

    // User A archives their own event
    const archRes = await apiJson(`/api/audit/personal/${targetEventId}/archive`, {
      method: 'PATCH',
      token: userA.token
    });
    assert.strictEqual(archRes.status, 200);

    // Verify it moved from active to archived
    const archivedList = await apiJson('/api/audit/personal?archived=true', { token: userA.token });
    assert.ok(archivedList.data.activities.some(e => e.id === targetEventId && e.is_archived === true));

    // User B cannot restore User A's archived event
    const crossRestore = await apiJson(`/api/audit/personal/${targetEventId}/restore`, {
      method: 'PATCH',
      token: userB.token
    });
    assert.strictEqual(crossRestore.status, 404);

    // User A restores event
    const restRes = await apiJson(`/api/audit/personal/${targetEventId}/restore`, {
      method: 'PATCH',
      token: userA.token
    });
    assert.strictEqual(restRes.status, 200);

    const activeAgain = await apiJson('/api/audit/personal?archived=false', { token: userA.token });
    assert.ok(activeAgain.data.activities.some(e => e.id === targetEventId && !e.is_archived));
  });

  test('6. Layer 1 Export CSV & PDF contain only User A records', async () => {
    const csvRes = await fetch(`${baseUrl}/api/audit/personal/export?format=csv&archived=all`, {
      headers: { Authorization: `Bearer ${userA.token}` }
    });
    assert.strictEqual(csvRes.status, 200);
    assert.match(csvRes.headers.get('content-type') || '', /text\/csv/);
    const csvText = await csvRes.text();
    assert.ok(csvText.includes('FILE_UPLOAD'));
    assert.ok(!csvText.includes('userB-doc.png'), 'Export must never leak User B data');

    const pdfRes = await fetch(`${baseUrl}/api/audit/personal/export?format=pdf&archived=all`, {
      headers: { Authorization: `Bearer ${userA.token}` }
    });
    assert.strictEqual(pdfRes.status, 200);
    assert.match(pdfRes.headers.get('content-type') || '', /application\/pdf/);
    const pdfBuf = Buffer.from(await pdfRes.arrayBuffer());
    assert.ok(pdfBuf.toString('utf8', 0, 8).startsWith('%PDF-1.4'));
    assert.ok(!pdfBuf.toString('utf8').includes('userB-doc.png'));
  });

  test('7. Layer 1 Delete Individual Event & Clear My History preserve Layer 2 & User B records', async () => {
    const listA = await apiJson('/api/audit/personal?archived=false', { token: userA.token });
    const eventToDelete = listA.data.activities[0];
    const initialProtA = await apiJson('/api/audit/protected', { token: userA.token });
    const initialProtCountA = initialProtA.data.events.length;

    // User B cannot delete User A event
    const crossDel = await apiJson(`/api/audit/personal/${eventToDelete.id}`, {
      method: 'DELETE',
      token: userB.token
    });
    assert.strictEqual(crossDel.status, 404);

    // User A deletes single event
    const delOne = await apiJson(`/api/audit/personal/${eventToDelete.id}`, {
      method: 'DELETE',
      token: userA.token
    });
    assert.strictEqual(delOne.status, 200);

    // Layer 2 must remain intact and record AUDIT_EVENT_DELETED
    const afterDelProtA = await apiJson('/api/audit/protected', { token: userA.token });
    assert.ok(afterDelProtA.data.events.length > initialProtCountA);
    assert.ok(afterDelProtA.data.events.some(e => e.event_type === 'AUDIT_EVENT_DELETED'));

    // Snapshot User B personal history count before User A clears
    const listBBefore = await apiJson('/api/audit/personal?archived=all', { token: userB.token });
    const countBBefore = listBBefore.data.activities.length;
    assert.ok(countBBefore >= 2);

    const invalidScope = await apiJson('/api/audit/personal?scope=unknown', {
      method: 'DELETE',
      token: userA.token
    });
    assert.strictEqual(invalidScope.status, 400);
    const listAfterInvalidScope = await apiJson('/api/audit/personal?archived=all', { token: userA.token });
    assert.ok(listAfterInvalidScope.data.activities.length > 0, 'Invalid scope must not clear personal history');

    // User A clears ALL their personal history
    const clearRes = await apiJson('/api/audit/personal?scope=all', {
      method: 'DELETE',
      token: userA.token
    });
    assert.strictEqual(clearRes.status, 200);

    // User A personal history is now empty
    const listAAfter = await apiJson('/api/audit/personal?archived=all', { token: userA.token });
    assert.strictEqual(listAAfter.data.activities.length, 0);

    // User B personal history is COMPLETELY UNAFFECTED
    const listBAfter = await apiJson('/api/audit/personal?archived=all', { token: userB.token });
    assert.strictEqual(listBAfter.data.activities.length, countBBefore);

    // User A Layer 2 Protected Security Audit Trail STILL preserves all security evidence + AUDIT_HISTORY_CLEARED
    const protAfterClear = await apiJson('/api/audit/protected', { token: userA.token });
    assert.ok(protAfterClear.data.events.some(e => e.event_type === 'FILE_UPLOAD'));
    assert.ok(protAfterClear.data.events.some(e => e.event_type === 'SHARE_CREATED'));
    assert.ok(protAfterClear.data.events.some(e => e.event_type === 'AUDIT_HISTORY_CLEARED'));

    // Layer 2 modification must be rejected with HTTP 403
    const protDelAttempt = await apiJson('/api/audit/protected', {
      method: 'DELETE',
      token: userA.token
    });
    assert.strictEqual(protDelAttempt.status, 403);

    // Cleanup test files created in localStore
    await localStore.deleteFile(fileAId);
    await localStore.deleteFile(fileBId);
  });
});
