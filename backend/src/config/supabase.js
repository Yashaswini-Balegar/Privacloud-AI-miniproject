import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { hashPassword, verifyPassword } from '../utils/authUtils.js';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const STORE_DIR = path.resolve(process.env.PRIVACLOUD_LOCAL_STORAGE_DIR || path.join(__dirname, '../../.local_storage'));
const DB_FILE = path.join(STORE_DIR, 'db.json');
const BLOBS_DIR = path.join(STORE_DIR, 'blobs');

const SUPABASE_URL = process.env.SUPABASE_URL || '';
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
const STORAGE_BUCKET = process.env.SUPABASE_STORAGE_BUCKET || 'privacloud-storage';
const DEMO_LOGIN_ENABLED = process.env.DEMO_LOGIN_ENABLED === 'true';
const DEMO_PASSWORD = process.env.DEMO_PASSWORD || '';

if (DEMO_LOGIN_ENABLED && (DEMO_PASSWORD.length < 16 || DEMO_PASSWORD.startsWith('replace-with-'))) {
  throw new Error('DEMO_PASSWORD must be configured with a unique value of at least 16 characters when demo login is enabled.');
}

export const USER_QUOTA_BYTES = (parseInt(process.env.USER_QUOTA_GB, 10) || 10) * 1024 * 1024 * 1024; // 10 GB per-user quota
export const MAX_FILE_SIZE_BYTES = 25 * 1024 * 1024; // 25 MB per file

const isConfigured = 
  SUPABASE_URL.startsWith('http') && 
  SUPABASE_SERVICE_ROLE_KEY && 
  !SUPABASE_URL.includes('your-project-id');

let supabase = null;
if (isConfigured) {
  supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
    auth: { autoRefreshToken: false, persistSession: false }
  });
}

export function createSupabaseAuthClient() {
  if (!isConfigured) return null;
  const authKey = process.env.SUPABASE_ANON_KEY || SUPABASE_SERVICE_ROLE_KEY;
  return createClient(SUPABASE_URL, authKey, {
    auth: { autoRefreshToken: false, persistSession: false }
  });
}

/**
 * High-fidelity persistent & transactional local store for standalone demo & testing
 */
class LocalStoreFallback {
  constructor() {
    this.files = new Map();
    this.shares = new Map();
    this.users = new Map();
    this.securityEvents = [];
    this.personalActivities = [];
    this.storageBlobs = new Map(); // path -> { buffer, mimeType }

    this._initStorage();
  }

  _initStorage() {
    try {
      if (!fs.existsSync(STORE_DIR)) fs.mkdirSync(STORE_DIR, { recursive: true });
      if (!fs.existsSync(BLOBS_DIR)) fs.mkdirSync(BLOBS_DIR, { recursive: true });

      if (fs.existsSync(DB_FILE)) {
        const raw = fs.readFileSync(DB_FILE, 'utf-8');
        const data = JSON.parse(raw);
        if (Array.isArray(data.files)) {
          for (const f of data.files) this.files.set(f.id, f);
        }
        if (Array.isArray(data.shares)) {
          for (const s of data.shares) this.shares.set(s.id, s);
        }
        if (Array.isArray(data.users)) {
          for (const u of data.users) this.users.set(u.id, u);
        }
        if (Array.isArray(data.securityEvents)) {
          this.securityEvents = data.securityEvents;
        }
        if (Array.isArray(data.personalActivities)) {
          this.personalActivities = data.personalActivities;
        } else if (this.securityEvents.length > 0) {
          // One-time backfill for existing local_storage DBs upgrading to Dual-Layer Audit Trail
          this.personalActivities = this.securityEvents
            .filter(e => Boolean(e.user_id))
            .map(e => ({
              id: crypto.randomUUID(),
              source_event_id: e.id,
              user_id: e.user_id,
              file_id: e.file_id || null,
              share_id: e.share_id || null,
              event_type: e.event_type,
              event_category: e.event_category || 'SECURITY',
              event_status: e.event_status,
              safe_metadata: e.safe_metadata || {},
              is_archived: false,
              archived_at: null,
              created_at: e.created_at
            }));
          this._persistDb();
        }
      }

      if (DEMO_LOGIN_ENABLED) {
        const seedDemoAccounts = this.users.size === 0;
        const demoAccounts = [{
          id: '00000000-0000-0000-0000-000000000001',
          email: 'security.officer@privacloud.ai',
          name: 'Security Officer'
        }, {
          id: '00000000-0000-0000-0000-000000000002',
          email: 'demo.developer@privacloud.ai',
          name: 'Demo Developer'
        }];
        let usersChanged = false;

        for (const demoAccount of demoAccounts) {
          const existingUser = this.users.get(demoAccount.id);
          if (existingUser && existingUser.email === demoAccount.email
            && !existingUser.password_updated_at
            && !verifyPassword(DEMO_PASSWORD, existingUser.salt, existingUser.password_hash)) {
            const credentials = hashPassword(DEMO_PASSWORD);
            this.users.set(demoAccount.id, {
              ...existingUser,
              password_hash: credentials.hash,
              salt: credentials.salt
            });
            usersChanged = true;
          } else if (seedDemoAccounts) {
            const credentials = hashPassword(DEMO_PASSWORD);
            this.users.set(demoAccount.id, {
              ...demoAccount,
              password_hash: credentials.hash,
              salt: credentials.salt,
              token_version: 0,
              created_at: new Date().toISOString()
            });
            usersChanged = true;
          }
        }

        if (usersChanged) this._persistDb();
      }
    } catch (e) {
      console.warn('LocalStore init warning:', e.message);
    }
  }

  _persistDb() {
    const payload = {
      users: Array.from(this.users.values()),
      files: Array.from(this.files.values()),
      shares: Array.from(this.shares.values()),
      securityEvents: this.securityEvents,
      personalActivities: this.personalActivities
    };
    fs.writeFileSync(DB_FILE, JSON.stringify(payload, null, 2), 'utf-8');
  }

  // Users
  async findUserByEmail(email) {
    if (!email) return null;
    const cleanEmail = email.trim().toLowerCase();
    for (const u of this.users.values()) {
      if (u.email && u.email.toLowerCase() === cleanEmail) {
        return u;
      }
    }
    return null;
  }

  async getUserById(id) {
    return this.users.get(id) || null;
  }

  async insertUser(userRecord) {
    this.users.set(userRecord.id, userRecord);
    this._persistDb();
    return userRecord;
  }

  async updateUser(userId, updates) {
    const user = this.users.get(userId);
    if (!user) return null;
    const updated = { ...user, ...updates };
    this.users.set(userId, updated);
    this._persistDb();
    return updated;
  }

  _getBlobFilePath(storagePath) {
    const safeName = Buffer.from(storagePath).toString('hex');
    return path.join(BLOBS_DIR, safeName);
  }

  // Storage
  async uploadFile(storagePath, buffer, mimeType) {
    this.storageBlobs.set(storagePath, { buffer, mimeType });
    try {
      const filePath = this._getBlobFilePath(storagePath);
      fs.writeFileSync(filePath, buffer);
    } catch (e) {
      console.warn('Blob write error:', e.message);
    }
    return { data: { path: storagePath }, error: null };
  }

  async downloadFile(storagePath) {
    let file = this.storageBlobs.get(storagePath);
    if (!file) {
      try {
        const filePath = this._getBlobFilePath(storagePath);
        if (fs.existsSync(filePath)) {
          const buffer = fs.readFileSync(filePath);
          file = { buffer, mimeType: 'image/png' };
          this.storageBlobs.set(storagePath, file);
        }
      } catch (e) {
        console.warn('Blob read error:', e.message);
      }
    }
    if (!file) return { data: null, error: new Error('File not found in storage') };
    return { data: file.buffer, mimeType: file.mimeType, error: null };
  }

  // Files
  async insertFile(fileRecord) {
    const record = {
      ...fileRecord,
      uploaded_at: new Date().toISOString()
    };
    this.files.set(fileRecord.id, record);
    this._persistDb();
    return record;
  }

  async updateFile(fileId, updates) {
    const file = this.files.get(fileId);
    if (!file) return null;
    const updated = { ...file, ...updates };
    this.files.set(fileId, updated);
    this._persistDb();
    return updated;
  }

  async getFilesByUser(userId) {
    return Array.from(this.files.values())
      .filter(f => f.user_id === userId)
      .sort((a, b) => new Date(b.uploaded_at) - new Date(a.uploaded_at));
  }

  async getFileById(fileId) {
    return this.files.get(fileId) || null;
  }

  async deleteFile(fileId) {
    const file = this.files.get(fileId);
    if (file) {
      this.storageBlobs.delete(file.storage_path_original);
      try {
        const p1 = this._getBlobFilePath(file.storage_path_original);
        if (fs.existsSync(p1)) fs.unlinkSync(p1);
      } catch (e) {}

      if (file.storage_path_masked) {
        this.storageBlobs.delete(file.storage_path_masked);
        try {
          const p2 = this._getBlobFilePath(file.storage_path_masked);
          if (fs.existsSync(p2)) fs.unlinkSync(p2);
        } catch (e) {}
      }
      this.files.delete(fileId);
      // Remove associated shares
      for (const [sId, share] of this.shares.entries()) {
        if (share.file_id === fileId) {
          this.shares.delete(sId);
        }
      }
      this._persistDb();
    }
    return true;
  }

  async getUserStorageUsed(userId) {
    let sum = 0;
    for (const file of this.files.values()) {
      if (file.user_id === userId) {
        sum += file.size_bytes || 0;
      }
    }
    return sum;
  }

  // Shares
  async createShare(shareRecord) {
    const record = {
      ...shareRecord,
      created_at: new Date().toISOString()
    };
    this.shares.set(shareRecord.id, record);
    this._persistDb();
    return record;
  }

  async updateShare(shareId, updates) {
    const share = this.shares.get(shareId);
    if (!share) return null;
    const updated = { ...share, ...updates };
    this.shares.set(shareId, updated);
    this._persistDb();
    return updated;
  }

  async incrementShareOtpAttempts(shareId, expectedAttempts) {
    const share = this.shares.get(shareId);
    if (
      !share ||
      share.status !== 'OTP_PENDING' ||
      share.otp_attempts !== expectedAttempts ||
      share.otp_attempts >= 5
    ) return false;
    this.shares.set(shareId, { ...share, otp_attempts: share.otp_attempts + 1 });
    this._persistDb();
    return true;
  }

  async verifyShareOtp(shareId, expectedOtpHash, expectedAttempts, otpExpiresAt, updates) {
    const share = this.shares.get(shareId);
    if (
      !share ||
      share.status !== 'OTP_PENDING' ||
      share.otp_hash !== expectedOtpHash ||
      share.otp_attempts !== expectedAttempts ||
      share.otp_attempts >= 5 ||
      !otpExpiresAt ||
      new Date(otpExpiresAt) <= new Date()
    ) return false;
    this.shares.set(shareId, { ...share, ...updates });
    this._persistDb();
    return true;
  }

  async claimShareDownload({ shareId, email, verificationHash, now }) {
    const share = this.shares.get(shareId);
    if (
      !share ||
      share.status !== 'VERIFIED' ||
      share.authorized_email?.toLowerCase() !== email?.toLowerCase() ||
      share.otp_verification_hash !== verificationHash ||
      !share.otp_verification_expires_at ||
      new Date(share.otp_verification_expires_at) <= new Date(now) ||
      new Date(share.expires_at) <= new Date(now)
    ) return false;

    this.shares.set(shareId, {
      ...share,
      status: 'USED',
      used_at: now,
      otp_verification_hash: null,
      otp_verification_expires_at: null
    });
    this._persistDb();
    return true;
  }

  async getShareByTokenHash(tokenHash) {
    for (const share of this.shares.values()) {
      if (share.token_hash === tokenHash) return share;
    }
    return null;
  }

  async getSharesByFileId(fileId) {
    return Array.from(this.shares.values()).filter(s => s.file_id === fileId);
  }

  async getAllShares() {
    return Array.from(this.shares.values());
  }

  // Layer 2: Protected Security Events (Immutable Audit Trail)
  async recordSecurityEvent(eventRecord) {
    const event = {
      id: eventRecord.id || crypto.randomUUID(),
      ...eventRecord,
      created_at: eventRecord.created_at || new Date().toISOString()
    };
    this.securityEvents.unshift(event);
    this._persistDb();
    return event;
  }

  async getSecurityEvents(filter = {}) {
    let events = [...this.securityEvents];
    if (filter.userId) {
      events = events.filter(e => e.user_id === filter.userId);
    }
    if (filter.eventType) {
      events = events.filter(e => e.event_type === filter.eventType);
    }
    if (filter.eventStatus) {
      events = events.filter(e => e.event_status === filter.eventStatus);
    }
    return events;
  }

  // Layer 1: Personal Activity History (User-Manageable, strictly owner-isolated)
  async recordPersonalActivity(activityRecord) {
    const item = {
      id: activityRecord.id || crypto.randomUUID(),
      source_event_id: activityRecord.source_event_id || null,
      user_id: activityRecord.user_id,
      file_id: activityRecord.file_id || null,
      share_id: activityRecord.share_id || null,
      event_type: activityRecord.event_type,
      event_category: activityRecord.event_category || 'SECURITY',
      event_status: activityRecord.event_status,
      safe_metadata: activityRecord.safe_metadata || {},
      is_archived: false,
      archived_at: null,
      created_at: activityRecord.created_at || new Date().toISOString()
    };
    this.personalActivities.unshift(item);
    this._persistDb();
    return item;
  }

  async getPersonalActivities(filter = {}) {
    if (!filter.userId) return [];
    let items = this.personalActivities.filter(a => a.user_id === filter.userId);
    if (filter.archived === true) {
      items = items.filter(a => a.is_archived === true);
    } else if (filter.archived === false) {
      items = items.filter(a => !a.is_archived);
    }
    if (filter.eventType) {
      items = items.filter(a => a.event_type === filter.eventType);
    }
    if (filter.category) {
      items = items.filter(a => a.event_category === filter.category);
    }
    if (filter.eventStatus) {
      items = items.filter(a => a.event_status === filter.eventStatus);
    }
    return items.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
  }

  async archivePersonalActivities(userId, ids = []) {
    if (!userId || !Array.isArray(ids) || ids.length === 0) return [];
    const idSet = new Set(ids);
    const updated = [];
    const now = new Date().toISOString();
    this.personalActivities = this.personalActivities.map(item => {
      if (item.user_id === userId && idSet.has(item.id) && !item.is_archived) {
        const next = { ...item, is_archived: true, archived_at: now };
        updated.push(next);
        return next;
      }
      return item;
    });
    if (updated.length > 0) this._persistDb();
    return updated;
  }

  async restorePersonalActivities(userId, ids = []) {
    if (!userId || !Array.isArray(ids) || ids.length === 0) return [];
    const idSet = new Set(ids);
    const updated = [];
    this.personalActivities = this.personalActivities.map(item => {
      if (item.user_id === userId && idSet.has(item.id) && item.is_archived) {
        const next = { ...item, is_archived: false, archived_at: null };
        updated.push(next);
        return next;
      }
      return item;
    });
    if (updated.length > 0) this._persistDb();
    return updated;
  }

  async deletePersonalActivities(userId, ids = []) {
    if (!userId || !Array.isArray(ids) || ids.length === 0) return 0;
    const idSet = new Set(ids);
    const before = this.personalActivities.length;
    this.personalActivities = this.personalActivities.filter(
      item => !(item.user_id === userId && idSet.has(item.id))
    );
    const deletedCount = before - this.personalActivities.length;
    if (deletedCount > 0) this._persistDb();
    return deletedCount;
  }

  async clearPersonalHistory(userId, scope = 'all') {
    if (!userId) return 0;
    const before = this.personalActivities.length;
    this.personalActivities = this.personalActivities.filter(item => {
      if (item.user_id !== userId) return true;
      if (scope === 'active') return item.is_archived === true;
      if (scope === 'archived') return !item.is_archived;
      return false; // 'all' removes all personal history items for this user only
    });
    const deletedCount = before - this.personalActivities.length;
    if (deletedCount > 0) this._persistDb();
    return deletedCount;
  }
}

export const localStore = new LocalStoreFallback();
export { isConfigured, supabase, STORAGE_BUCKET };
