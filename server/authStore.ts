import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { generateUuidV7, nowIsoUtc } from '../src/contract/uuid.ts';

export type ServerAuthProvider = 'email' | 'google' | 'apple' | 'microsoft' | 'github' | 'guest';

export interface StoredProviderLink {
  provider: Exclude<ServerAuthProvider, 'guest'>;
  providerUserId: string;
  email?: string;
  linkedAt: string;
}

export interface StoredAuthUser {
  id: string;
  name: string;
  email?: string;
  avatarUrl?: string;
  passwordHash?: string; // scrypt:saltHex:hashHex
  passwordSalt?: string;
  isGuest: boolean;
  primaryProvider: ServerAuthProvider;
  providers: StoredProviderLink[];
  createdAt: string;
  lastLoginAt: string;
}

export interface StoredAuthSession {
  id: string; // opaque random token id stored in HttpOnly cookie
  userId: string;
  provider: ServerAuthProvider;
  createdAt: string;
  expiresAtMs: number;
}

interface AuthDatabase {
  users: StoredAuthUser[];
  sessions: StoredAuthSession[];
}

export interface PublicAuthUser {
  id: string;
  name: string;
  email?: string;
  identifier: string;
  avatarUrl?: string;
  provider: ServerAuthProvider;
  providers: ServerAuthProvider[];
  isGuest: boolean;
  createdAt: string;
  lastLoginAt: string;
}

const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days
const MAX_SESSIONS = 10_000;

function getAuthDataDir(): string {
  const envDir = process.env.SMAX_CLOUD_DATA_DIR?.trim() || '.smax-cloud-data';
  return path.resolve(process.cwd(), envDir);
}

function getAuthFilePath(): string {
  return path.join(getAuthDataDir(), 'auth.json');
}

function ensureAuthDb(): AuthDatabase {
  const dir = getAuthDataDir();
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  const file = getAuthFilePath();
  if (!fs.existsSync(file)) {
    return { users: [], sessions: [] };
  }
  try {
    const raw = fs.readFileSync(file, 'utf-8');
    const parsed = JSON.parse(raw) as Partial<AuthDatabase>;
    return {
      users: Array.isArray(parsed.users) ? parsed.users : [],
      sessions: Array.isArray(parsed.sessions) ? parsed.sessions : [],
    };
  } catch {
    return { users: [], sessions: [] };
  }
}

function writeAuthDb(db: AuthDatabase): void {
  const dir = getAuthDataDir();
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  const now = Date.now();
  db.sessions = db.sessions.filter((s) => s.expiresAtMs > now);
  if (db.sessions.length > MAX_SESSIONS) {
    db.sessions = db.sessions.slice(db.sessions.length - MAX_SESSIONS);
  }
  const file = getAuthFilePath();
  const tmp = `${file}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(db, null, 2), 'utf-8');
  fs.renameSync(tmp, file);
}

export function hashPasswordScrypt(password: string): { salt: string; hash: string } {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return { salt, hash: derived };
}

export function verifyPasswordScrypt(password: string, salt: string, storedHashHex: string): boolean {
  try {
    const derived = crypto.scryptSync(password, salt, 64);
    const expected = Buffer.from(storedHashHex, 'hex');
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

export function normalizeEmail(raw: string): string {
  return raw.trim().toLowerCase();
}

export function isValidEmail(raw: string): boolean {
  const email = normalizeEmail(raw);
  return email.length >= 5 && email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

export function toPublicAuthUser(user: StoredAuthUser, activeProvider?: ServerAuthProvider): PublicAuthUser {
  const providers = Array.from(
    new Set<ServerAuthProvider>([
      ...(user.isGuest ? (['guest'] as ServerAuthProvider[]) : []),
      ...user.providers.map((p) => p.provider),
    ]),
  );
  if (providers.length === 0) providers.push(user.primaryProvider);
  const provider = activeProvider || user.primaryProvider;
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    identifier: user.email || (user.isGuest ? 'حساب زائر مؤقت' : user.id),
    avatarUrl: user.avatarUrl,
    provider,
    providers,
    isGuest: user.isGuest,
    createdAt: user.createdAt,
    lastLoginAt: user.lastLoginAt,
  };
}

export function registerEmailUser(params: {
  name: string;
  email: string;
  password: string;
}): { ok: true; user: PublicAuthUser; sessionId: string } | { ok: false; code: 'validation' | 'exists'; error: string } {
  const name = (typeof params.name === 'string' ? params.name : '').trim().slice(0, 100);
  const email = normalizeEmail(typeof params.email === 'string' ? params.email : '');
  const password = params.password;

  if (name.length < 2) {
    return { ok: false, code: 'validation', error: 'يرجى إدخال الاسم الكامل (حرفين على الأقل).' };
  }
  if (!isValidEmail(email)) {
    return { ok: false, code: 'validation', error: 'يرجى إدخال بريد إلكتروني صحيح.' };
  }
  if (typeof password !== 'string' || password.length < 8) {
    return { ok: false, code: 'validation', error: 'كلمة المرور يجب أن تكون 8 أحرف على الأقل لحماية حسابك.' };
  }
  if (password.length > 200) {
    return { ok: false, code: 'validation', error: 'كلمة المرور طويلة جداً.' };
  }

  const db = ensureAuthDb();
  const existing = db.users.find((u) => !u.isGuest && u.email && normalizeEmail(u.email) === email);
  if (existing) {
    return { ok: false, code: 'exists', error: 'هذا البريد الإلكتروني مسجل مسبقاً. يمكنك تسجيل الدخول به.' };
  }

  const now = nowIsoUtc();
  const { salt, hash } = hashPasswordScrypt(password);
  const user: StoredAuthUser = {
    id: `usr_${generateUuidV7().replace(/-/g, '')}`,
    name,
    email,
    passwordSalt: salt,
    passwordHash: hash,
    isGuest: false,
    primaryProvider: 'email',
    providers: [{ provider: 'email', providerUserId: email, email, linkedAt: now }],
    createdAt: now,
    lastLoginAt: now,
  };
  db.users.push(user);

  const sessionId = crypto.randomBytes(32).toString('hex');
  db.sessions.push({
    id: sessionId,
    userId: user.id,
    provider: 'email',
    createdAt: now,
    expiresAtMs: Date.now() + SESSION_TTL_MS,
  });
  writeAuthDb(db);

  return { ok: true, user: toPublicAuthUser(user, 'email'), sessionId };
}

export function loginEmailUser(params: {
  email: string;
  password: string;
}): { ok: true; user: PublicAuthUser; sessionId: string } | { ok: false; error: string } {
  const email = normalizeEmail(typeof params.email === 'string' ? params.email : '');
  const password = params.password;
  if (!isValidEmail(email) || typeof password !== 'string' || password.length === 0) {
    return { ok: false, error: 'يرجى إدخال البريد الإلكتروني وكلمة المرور.' };
  }

  const db = ensureAuthDb();
  const user = db.users.find((u) => !u.isGuest && u.email && normalizeEmail(u.email) === email);
  if (!user || !user.passwordSalt || !user.passwordHash) {
    return { ok: false, error: 'البريد الإلكتروني أو كلمة المرور غير صحيحة.' };
  }
  if (!verifyPasswordScrypt(password, user.passwordSalt, user.passwordHash)) {
    return { ok: false, error: 'البريد الإلكتروني أو كلمة المرور غير صحيحة.' };
  }

  const now = nowIsoUtc();
  user.lastLoginAt = now;
  const sessionId = crypto.randomBytes(32).toString('hex');
  db.sessions.push({
    id: sessionId,
    userId: user.id,
    provider: 'email',
    createdAt: now,
    expiresAtMs: Date.now() + SESSION_TTL_MS,
  });
  writeAuthDb(db);

  return { ok: true, user: toPublicAuthUser(user, 'email'), sessionId };
}

export function createGuestUser(displayName?: string): { user: PublicAuthUser; sessionId: string } {
  const db = ensureAuthDb();
  const now = nowIsoUtc();
  const shortTag = crypto.randomBytes(2).toString('hex').toUpperCase();
  const cleanName = (typeof displayName === 'string' ? displayName : '').trim().slice(0, 60) || `طالب زائر #${shortTag}`;
  const user: StoredAuthUser = {
    id: `guest_${generateUuidV7().replace(/-/g, '')}`,
    name: cleanName,
    isGuest: true,
    primaryProvider: 'guest',
    providers: [],
    createdAt: now,
    lastLoginAt: now,
  };
  db.users.push(user);

  const sessionId = crypto.randomBytes(32).toString('hex');
  db.sessions.push({
    id: sessionId,
    userId: user.id,
    provider: 'guest',
    createdAt: now,
    expiresAtMs: Date.now() + SESSION_TTL_MS,
  });
  writeAuthDb(db);

  return { user: toPublicAuthUser(user, 'guest'), sessionId };
}

export function upsertOAuthUser(profile: {
  provider: Exclude<ServerAuthProvider, 'email' | 'guest'>;
  providerUserId: string;
  name: string;
  email?: string;
  emailVerified?: boolean;
  avatarUrl?: string;
}): { user: PublicAuthUser; sessionId: string } {
  const db = ensureAuthDb();
  const now = nowIsoUtc();
  const cleanEmail = profile.email && isValidEmail(profile.email) ? normalizeEmail(profile.email) : undefined;
  const cleanAvatar =
    profile.avatarUrl && /^https:\/\//i.test(profile.avatarUrl) ? profile.avatarUrl.slice(0, 500) : undefined;

  let user = db.users.find((u) =>
    u.providers.some(
      (p) => p.provider === profile.provider && p.providerUserId === profile.providerUserId,
    ),
  );

  // Only auto-link by email when the provider confirms the email is verified
  if (!user && cleanEmail && profile.emailVerified !== false) {
    user = db.users.find((u) => !u.isGuest && u.email && normalizeEmail(u.email) === cleanEmail);
  }

  if (user) {
    user.lastLoginAt = now;
    if (!user.name || user.name === 'مستخدم') {
      user.name = profile.name.trim().slice(0, 100) || user.name;
    }
    if (cleanAvatar && !user.avatarUrl) {
      user.avatarUrl = cleanAvatar;
    }
    if (cleanEmail && !user.email) {
      user.email = cleanEmail;
    }
    const hasLink = user.providers.some(
      (p) => p.provider === profile.provider && p.providerUserId === profile.providerUserId,
    );
    if (!hasLink) {
      user.providers.push({
        provider: profile.provider,
        providerUserId: profile.providerUserId,
        email: cleanEmail,
        linkedAt: now,
      });
    }
  } else {
    user = {
      id: `usr_${generateUuidV7().replace(/-/g, '')}`,
      name: profile.name.trim().slice(0, 100) || `${profile.provider} user`,
      email: cleanEmail,
      avatarUrl: cleanAvatar,
      isGuest: false,
      primaryProvider: profile.provider,
      providers: [
        {
          provider: profile.provider,
          providerUserId: profile.providerUserId,
          email: cleanEmail,
          linkedAt: now,
        },
      ],
      createdAt: now,
      lastLoginAt: now,
    };
    db.users.push(user);
  }

  const sessionId = crypto.randomBytes(32).toString('hex');
  db.sessions.push({
    id: sessionId,
    userId: user.id,
    provider: profile.provider,
    createdAt: now,
    expiresAtMs: Date.now() + SESSION_TTL_MS,
  });
  writeAuthDb(db);

  return { user: toPublicAuthUser(user, profile.provider), sessionId };
}

export function getAuthSessionById(sessionId: string | undefined): { user: PublicAuthUser; session: StoredAuthSession } | null {
  if (!sessionId || typeof sessionId !== 'string' || sessionId.length < 32) return null;
  const db = ensureAuthDb();
  const now = Date.now();
  const session = db.sessions.find((s) => s.id === sessionId && s.expiresAtMs > now);
  if (!session) return null;
  const user = db.users.find((u) => u.id === session.userId);
  if (!user) return null;
  return { user: toPublicAuthUser(user, session.provider), session };
}

export function revokeAuthSession(sessionId: string | undefined): boolean {
  if (!sessionId) return false;
  const db = ensureAuthDb();
  const before = db.sessions.length;
  db.sessions = db.sessions.filter((s) => s.id !== sessionId);
  if (db.sessions.length !== before) {
    writeAuthDb(db);
    return true;
  }
  return false;
}

export function getAuthUserById(userId: string): PublicAuthUser | null {
  if (!userId) return null;
  const db = ensureAuthDb();
  const user = db.users.find((u) => u.id === userId);
  if (!user) return null;
  return toPublicAuthUser(user);
}
