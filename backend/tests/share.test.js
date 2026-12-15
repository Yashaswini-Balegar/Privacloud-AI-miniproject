import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { hashToken } from '../src/utils/patterns.js';

const isolatedStoreDir = fs.mkdtempSync(path.join(os.tmpdir(), 'privacloud-share-test-'));
process.env.PRIVACLOUD_LOCAL_STORAGE_DIR = isolatedStoreDir;
if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
  process.env.JWT_SECRET = 'test-jwt-secret-key-for-isolated-share-suite-0123456789';
}

const [{ createShareLink, validateShareToken, recordEvent }, { localStore }] = await Promise.all([
  import('../src/services/shareService.js'),
  import('../src/config/supabase.js')
]);

after(() => {
  fs.rmSync(isolatedStoreDir, { recursive: true, force: true });
});

describe('PRIVACLOUD AI — Secure Sharing Service & HTTP 410 Gone Expiry', () => {

  test('createShareLink creates token and computes correct risk-based TTL', async () => {
    const fileId = crypto.randomUUID();
    await localStore.insertFile({
      id: fileId,
      user_id: 'test-user',
      filename: 'pan_card.jpg',
      storage_path_original: 'test-user/pan_card.jpg',
      mime_type: 'image/jpeg',
      size_bytes: 1024
    });

    const share = await createShareLink(fileId, 'High', 'recipient@example.test');
    assert.ok(share.rawToken);
    assert.strictEqual(share.ttlMinutes, 5, 'High risk files must have 5 minute TTL');
    assert.ok(new Date(share.expiresAt) > new Date());
  });

  test('validateShareToken grants access before expiration', async () => {
    const fileId = crypto.randomUUID();
    await localStore.insertFile({
      id: fileId,
      user_id: 'test-user',
      filename: 'doc.png',
      storage_path_original: 'test-user/doc.png',
      mime_type: 'image/png',
      size_bytes: 2048
    });

    const { rawToken } = await createShareLink(fileId, 'Low', 'recipient@example.test');
    const validated = await validateShareToken(rawToken);
    assert.ok(validated);
    assert.strictEqual(validated.file_id, fileId);
    assert.strictEqual(validated.authorized_email, 'recipient@example.test');
    assert.strictEqual(validated.files.filename, 'doc.png');
  });

  test('validateShareToken throws HTTP 410 Gone when token has expired', async () => {
    const fileId = crypto.randomUUID();
    const rawToken = 'expired-token-' + crypto.randomBytes(16).toString('hex');
    const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');

    // Create an already-expired share in localStore
    await localStore.insertFile({
      id: fileId,
      user_id: 'test-user',
      filename: 'expired.png',
      storage_path_original: 'test-user/expired.png',
      mime_type: 'image/png',
      size_bytes: 12
    });
    await localStore.createShare({
      id: crypto.randomUUID(),
      file_id: fileId,
      token_hash: tokenHash,
      authorized_email: 'recipient@example.test',
      status: 'CREATED',
      // Expired 10 minutes ago
      expires_at: new Date(Date.now() - 10 * 60 * 1000).toISOString(),
      created_at: new Date(Date.now() - 20 * 60 * 1000).toISOString()
    });

    try {
      await validateShareToken(rawToken);
      assert.fail('Expected HTTP 410 error was not thrown');
    } catch (err) {
      assert.strictEqual(err.status, 410, 'Must return HTTP 410 Gone on expiration');
      assert.strictEqual(err.code, 'LINK_EXPIRED');
    }
  });

  test('Access events (VIEW, DOWNLOAD, EXPIRED_ATTEMPT) are recorded in event log', async () => {
    const fileId = crypto.randomUUID();
    await localStore.insertFile({
      id: fileId,
      user_id: 'test-user',
      filename: 'events.png',
      storage_path_original: 'test-user/events.png',
      mime_type: 'image/png',
      size_bytes: 12
    });
    const { rawToken } = await createShareLink(fileId, 'Low', 'recipient@example.test');
    const shareId = (await localStore.getShareByTokenHash(hashToken(rawToken))).id;
    await recordEvent(shareId, 'VIEW');
    await recordEvent(shareId, 'DOWNLOAD');
    await recordEvent(shareId, 'EXPIRED_ATTEMPT');

    const events = await localStore.getSecurityEvents();
    const shareEvents = events.filter(e =>
      e.share_id === shareId &&
      ['LINK_EXPIRED', 'DOWNLOAD_COMPLETED', 'TRANSFER_VIEWED'].includes(e.event_type)
    );
    assert.strictEqual(shareEvents.length, 3);
    assert.deepStrictEqual(
      shareEvents.map(e => e.event_type),
      ['LINK_EXPIRED', 'DOWNLOAD_COMPLETED', 'TRANSFER_VIEWED']
    );
  });

});
