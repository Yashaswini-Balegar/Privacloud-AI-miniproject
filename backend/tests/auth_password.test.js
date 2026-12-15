import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import crypto from 'crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const isolatedStoreDir = fs.mkdtempSync(path.join(os.tmpdir(), 'privacloud-auth-test-'));
process.env.PRIVACLOUD_LOCAL_STORAGE_DIR = isolatedStoreDir;
process.env.PRIVACLOUD_DISABLE_SMTP = 'true';
if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
  process.env.JWT_SECRET = 'test-jwt-secret-key-for-auth-password-suite-0123456789';
}

const [{ default: app }, { localStore }] = await Promise.all([
  import('../src/app.js'),
  import('../src/config/supabase.js')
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

async function apiJson(endpoint, { method = 'GET', token, body } = {}) {
  const res = await fetch(`${baseUrl}${endpoint}`, {
    method,
    headers: {
      ...(body ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {})
    },
    body: body ? JSON.stringify(body) : undefined
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data };
}

describe('PRIVACLOUD AI — Forgot Password & Change Password Security Suite', () => {
  const suffix = crypto.randomBytes(4).toString('hex');
  const testEmail = `pwd.user.${suffix}@privacloud-test.local`;
  const initialPassword = 'InitialPassword123!';
  const recoveredPassword = 'RecoveredPassword456!';
  const changedPassword = 'ChangedPassword789!';

  let userId = null;
  let initialToken = null;
  let postResetToken = null;

  test('1. Forgot Password rejects invalid or unregistered emails cleanly', async () => {
    const badFormat = await apiJson('/api/auth/forgot-password', {
      method: 'POST',
      body: { email: 'not-an-email' }
    });
    assert.strictEqual(badFormat.status, 400);
    assert.strictEqual(badFormat.data.success, false);

    const unknownUser = await apiJson('/api/auth/forgot-password', {
      method: 'POST',
      body: { email: `nonexistent.${suffix}@privacloud-test.local` }
    });
    assert.strictEqual(unknownUser.status, 404);
    assert.strictEqual(unknownUser.data.success, false);
  });

  test('2. Complete Forgot Password flow validates OTP, enforces expiry & attempt lockout, resets password, and invalidates old tokens', async () => {
    const signupRes = await apiJson('/api/auth/signup', {
      method: 'POST',
      body: { email: testEmail, password: initialPassword, name: 'Password Tester' }
    });
    assert.strictEqual(signupRes.status, 201);
    userId = signupRes.data.user.id;
    initialToken = signupRes.data.token;

    // Request recovery OTP
    const forgotRes = await apiJson('/api/auth/forgot-password', {
      method: 'POST',
      body: { email: testEmail }
    });
    assert.strictEqual(forgotRes.status, 200);
    assert.strictEqual(forgotRes.data.mode, 'otp');
    assert.match(String(forgotRes.data.dev_otp), /^\d{6}$/);

    // Wrong OTP attempt
    const wrongOtp = await apiJson('/api/auth/verify-reset-otp', {
      method: 'POST',
      body: { email: testEmail, otp: '000000' }
    });
    assert.strictEqual(wrongOtp.status, 400);
    assert.match(wrongOtp.data.error, /remaining/i);

    // Expire OTP and verify rejection
    await localStore.updateUser(userId, {
      reset_otp_expires_at: new Date(Date.now() - 1000).toISOString()
    });
    const expiredOtp = await apiJson('/api/auth/verify-reset-otp', {
      method: 'POST',
      body: { email: testEmail, otp: forgotRes.data.dev_otp }
    });
    assert.strictEqual(expiredOtp.status, 400);
    assert.match(expiredOtp.data.error, /expired/i);

    // Request fresh OTP and test 5-attempt lockout
    const forgotRes2 = await apiJson('/api/auth/forgot-password', {
      method: 'POST',
      body: { email: testEmail }
    });
    assert.strictEqual(forgotRes2.status, 200);

    for (let i = 0; i < 4; i++) {
      const badTry = await apiJson('/api/auth/verify-reset-otp', {
        method: 'POST',
        body: { email: testEmail, otp: '111111' }
      });
      assert.strictEqual(badTry.status, 400);
    }
    const fifthBadTry = await apiJson('/api/auth/verify-reset-otp', {
      method: 'POST',
      body: { email: testEmail, otp: '111111' }
    });
    assert.strictEqual(fifthBadTry.status, 429);

    // Locked OTP must reject even valid code until a fresh code is requested
    const validAfterLock = await apiJson('/api/auth/verify-reset-otp', {
      method: 'POST',
      body: { email: testEmail, otp: forgotRes2.data.dev_otp }
    });
    assert.strictEqual(validAfterLock.status, 429);

    // Request fresh OTP and verify properly
    const forgotRes3 = await apiJson('/api/auth/forgot-password', {
      method: 'POST',
      body: { email: testEmail }
    });
    assert.strictEqual(forgotRes3.status, 200);

    const verifyOk = await apiJson('/api/auth/verify-reset-otp', {
      method: 'POST',
      body: { email: testEmail, otp: forgotRes3.data.dev_otp }
    });
    assert.strictEqual(verifyOk.status, 200);
    assert.ok(verifyOk.data.reset_token);

    // Password validation checks
    const mismatchReset = await apiJson('/api/auth/reset-password', {
      method: 'POST',
      body: {
        email: testEmail,
        reset_token: verifyOk.data.reset_token,
        new_password: recoveredPassword,
        confirm_password: 'DifferentPassword123!'
      }
    });
    assert.strictEqual(mismatchReset.status, 400);

    const shortReset = await apiJson('/api/auth/reset-password', {
      method: 'POST',
      body: {
        email: testEmail,
        reset_token: verifyOk.data.reset_token,
        new_password: '123',
        confirm_password: '123'
      }
    });
    assert.strictEqual(shortReset.status, 400);

    // Complete password reset
    const resetOk = await apiJson('/api/auth/reset-password', {
      method: 'POST',
      body: {
        email: testEmail,
        reset_token: verifyOk.data.reset_token,
        new_password: recoveredPassword,
        confirm_password: recoveredPassword
      }
    });
    assert.strictEqual(resetOk.status, 200);

    // Reset token is single-use
    const reuseReset = await apiJson('/api/auth/reset-password', {
      method: 'POST',
      body: {
        email: testEmail,
        reset_token: verifyOk.data.reset_token,
        new_password: 'AnotherPassword123!',
        confirm_password: 'AnotherPassword123!'
      }
    });
    assert.strictEqual(reuseReset.status, 400);

    // Pre-reset session token must be invalidated
    const staleMe = await apiJson('/api/auth/me', { token: initialToken });
    assert.strictEqual(staleMe.status, 401);

    // Old password must fail; recovered password must succeed
    const oldLogin = await apiJson('/api/auth/login', {
      method: 'POST',
      body: { email: testEmail, password: initialPassword }
    });
    assert.strictEqual(oldLogin.status, 401);

    const newLogin = await apiJson('/api/auth/login', {
      method: 'POST',
      body: { email: testEmail, password: recoveredPassword }
    });
    assert.strictEqual(newLogin.status, 200);
    assert.ok(newLogin.data.token);
    postResetToken = newLogin.data.token;

    // Verify audit trail records
    const protAudit = await apiJson('/api/audit/protected', { token: postResetToken });
    assert.strictEqual(protAudit.status, 200);
    assert.ok(protAudit.data.events.some(e => e.event_type === 'PASSWORD_RESET_REQUESTED'));
    assert.ok(protAudit.data.events.some(e => e.event_type === 'PASSWORD_RESET_COMPLETED'));
  });

  test('3. Authenticated Change Password validates inputs, verifies current password, updates password, and rotates session token', async () => {
    const unauth = await apiJson('/api/auth/change-password', {
      method: 'POST',
      body: { current_password: recoveredPassword, new_password: changedPassword }
    });
    assert.strictEqual(unauth.status, 401);

    const wrongCurrent = await apiJson('/api/auth/change-password', {
      method: 'POST',
      token: postResetToken,
      body: {
        current_password: 'WrongCurrentPassword!',
        new_password: changedPassword,
        confirm_password: changedPassword
      }
    });
    assert.strictEqual(wrongCurrent.status, 401);

    const samePassword = await apiJson('/api/auth/change-password', {
      method: 'POST',
      token: postResetToken,
      body: {
        current_password: recoveredPassword,
        new_password: recoveredPassword,
        confirm_password: recoveredPassword
      }
    });
    assert.strictEqual(samePassword.status, 400);

    const mismatchConfirm = await apiJson('/api/auth/change-password', {
      method: 'POST',
      token: postResetToken,
      body: {
        current_password: recoveredPassword,
        new_password: changedPassword,
        confirm_password: 'MismatchPassword!'
      }
    });
    assert.strictEqual(mismatchConfirm.status, 400);

    const changeOk = await apiJson('/api/auth/change-password', {
      method: 'POST',
      token: postResetToken,
      body: {
        current_password: recoveredPassword,
        new_password: changedPassword,
        confirm_password: changedPassword
      }
    });
    assert.strictEqual(changeOk.status, 200);
    assert.ok(changeOk.data.token);

    // Old token invalidated; fresh token active
    const oldSessionCheck = await apiJson('/api/auth/me', { token: postResetToken });
    assert.strictEqual(oldSessionCheck.status, 401);

    const newSessionCheck = await apiJson('/api/auth/me', { token: changeOk.data.token });
    assert.strictEqual(newSessionCheck.status, 200);
    assert.strictEqual(newSessionCheck.data.user.email, testEmail);

    // Sign in again with changed password works, previous fails
    const oldLoginAfterChange = await apiJson('/api/auth/login', {
      method: 'POST',
      body: { email: testEmail, password: recoveredPassword }
    });
    assert.strictEqual(oldLoginAfterChange.status, 401);

    const newLoginAfterChange = await apiJson('/api/auth/login', {
      method: 'POST',
      body: { email: testEmail, password: changedPassword }
    });
    assert.strictEqual(newLoginAfterChange.status, 200);

    // Audit records PASSWORD_CHANGED & PASSWORD_CHANGE_FAILED
    const protAudit = await apiJson('/api/audit/protected', { token: newLoginAfterChange.data.token });
    assert.ok(protAudit.data.events.some(e => e.event_type === 'PASSWORD_CHANGED'));
    assert.ok(protAudit.data.events.some(e => e.event_type === 'PASSWORD_CHANGE_FAILED'));
  });
});
