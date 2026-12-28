import crypto from 'node:crypto';
import type { ServerAuthProvider } from './authStore.ts';

export type OAuthProviderKey = Exclude<ServerAuthProvider, 'email' | 'guest'>;

export interface OAuthProviderSpec {
  key: OAuthProviderKey;
  labelEn: string;
  labelAr: string;
  clientIdEnv: string;
  clientSecretEnv: string;
  authorizeUrl: string;
  tokenUrl: string;
  scope: string;
  docsUrl: string;
  usesFormPost?: boolean;
  supportsPkce?: boolean;
}

export const OAUTH_PROVIDERS: Record<OAuthProviderKey, OAuthProviderSpec> = {
  google: {
    key: 'google',
    labelEn: 'Google',
    labelAr: 'Google',
    clientIdEnv: 'GOOGLE_CLIENT_ID',
    clientSecretEnv: 'GOOGLE_CLIENT_SECRET',
    authorizeUrl: 'https://accounts.google.com/o/oauth2/v2/auth',
    tokenUrl: 'https://oauth2.googleapis.com/token',
    scope: 'openid email profile',
    docsUrl: 'https://console.cloud.google.com/apis/credentials',
    supportsPkce: true,
  },
  apple: {
    key: 'apple',
    labelEn: 'Apple',
    labelAr: 'Apple',
    clientIdEnv: 'APPLE_CLIENT_ID',
    clientSecretEnv: 'APPLE_CLIENT_SECRET',
    authorizeUrl: 'https://appleid.apple.com/auth/authorize',
    tokenUrl: 'https://appleid.apple.com/auth/token',
    scope: 'name email',
    docsUrl: 'https://developer.apple.com/account/resources/identifiers/list/serviceId',
    usesFormPost: true,
    supportsPkce: false,
  },
  microsoft: {
    key: 'microsoft',
    labelEn: 'Microsoft',
    labelAr: 'Microsoft',
    clientIdEnv: 'MICROSOFT_CLIENT_ID',
    clientSecretEnv: 'MICROSOFT_CLIENT_SECRET',
    authorizeUrl: 'https://login.microsoftonline.com/common/oauth2/v2.0/authorize',
    tokenUrl: 'https://login.microsoftonline.com/common/oauth2/v2.0/token',
    scope: 'openid email profile User.Read',
    docsUrl: 'https://portal.azure.com/#view/Microsoft_AAD_RegisteredApps/ApplicationsListBlade',
    supportsPkce: true,
  },
  github: {
    key: 'github',
    labelEn: 'GitHub',
    labelAr: 'GitHub',
    clientIdEnv: 'GITHUB_CLIENT_ID',
    clientSecretEnv: 'GITHUB_CLIENT_SECRET',
    authorizeUrl: 'https://github.com/login/oauth/authorize',
    tokenUrl: 'https://github.com/login/oauth/access_token',
    scope: 'read:user user:email',
    docsUrl: 'https://github.com/settings/developers',
    supportsPkce: true,
  },
};

export const OAUTH_PROVIDER_KEYS = Object.keys(OAUTH_PROVIDERS) as OAuthProviderKey[];

export function isOAuthProviderKey(raw: string): raw is OAuthProviderKey {
  return raw in OAUTH_PROVIDERS;
}

export function getAppUrl(): string {
  const raw = process.env['APP_URL']?.trim();
  if (!raw || raw === 'MY_APP_URL') {
    return 'http://localhost:3000';
  }
  return raw.replace(/\/+$/, '');
}

export function getExpectedOrigin(): string {
  try {
    return new URL(getAppUrl()).origin;
  } catch {
    return 'http://localhost:3000';
  }
}

export function isAllowedOAuthMutationOrigin(
  originHeader: string | undefined,
  hostHeader: string | undefined,
  forwardedHostHeader?: string | undefined,
): boolean {
  if (!originHeader) return false;
  let parsed: URL;
  try {
    parsed = new URL(originHeader);
  } catch {
    return false;
  }
  const normalizedOrigin = parsed.origin.toLowerCase();
  const expectedOrigin = getExpectedOrigin().toLowerCase();
  if (normalizedOrigin === expectedOrigin) return true;

  // Allow matching exact forwarded host/host in local dev or reverse proxy
  const candidates = new Set<string>();
  const fh = (forwardedHostHeader || '').split(',')[0].trim().toLowerCase();
  const hh = (hostHeader || '').split(',')[0].trim().toLowerCase();
  if (fh) candidates.add(fh);
  if (hh) candidates.add(hh);
  return candidates.has(parsed.host.toLowerCase());
}

export function getProviderCallbackUrl(provider: OAuthProviderKey): string {
  return `${getAppUrl()}/auth/callback/${provider}`;
}

export type OAuthConfigIssue = 'missing' | 'placeholder' | 'format';

const PLACEHOLDER_SECRET_PATTERNS = [
  /^client\s*id$/i,
  /^client\s*secret$/i,
  /^your[\s_-]/i,
  /^my[\s_-]/i,
  /^paste[\s_-]/i,
  /^enter[\s_-]/i,
  /^replace[\s_-]/i,
  /^todo/i,
  /^placeholder$/i,
  /^changeme$/i,
  /^example$/i,
  /^<.*>$/,
];

function isPlaceholderCredential(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed) return true;
  return PLACEHOLDER_SECRET_PATTERNS.some((re) => re.test(trimmed));
}

export function getProviderCredentials(provider: OAuthProviderKey): {
  configured: boolean;
  clientId: string;
  clientSecret: string;
  configIssue?: OAuthConfigIssue;
  configHintAr?: string;
  configHintEn?: string;
} {
  const spec = OAUTH_PROVIDERS[provider];
  const clientId = (process.env[spec.clientIdEnv] || '').trim();
  const clientSecret = (process.env[spec.clientSecretEnv] || '').trim();

  if (!clientId || !clientSecret) {
    return {
      configured: false,
      clientId,
      clientSecret,
      configIssue: 'missing',
      configHintAr: `مزوّد ${spec.labelEn} غير مُفعّل بعد. يرجى إضافة ${spec.clientIdEnv} و ${spec.clientSecretEnv} في Settings > Secrets.`,
      configHintEn: `${spec.labelEn} is not configured yet. Add ${spec.clientIdEnv} and ${spec.clientSecretEnv} in Settings > Secrets.`,
    };
  }

  const idIsPlaceholder = isPlaceholderCredential(clientId);
  const secretIsPlaceholder = isPlaceholderCredential(clientSecret);
  if (idIsPlaceholder || secretIsPlaceholder) {
    const offendingVars = [
      ...(idIsPlaceholder ? [spec.clientIdEnv] : []),
      ...(secretIsPlaceholder ? [spec.clientSecretEnv] : []),
    ].join(' و ');
    const offendingVarsEn = [
      ...(idIsPlaceholder ? [spec.clientIdEnv] : []),
      ...(secretIsPlaceholder ? [spec.clientSecretEnv] : []),
    ].join(' and ');
    return {
      configured: false,
      clientId,
      clientSecret,
      configIssue: 'placeholder',
      configHintAr: `ما زال هناك نص مؤقت داخل ${offendingVars} في Settings > Secrets بدلاً من القيمة الحقيقية من لوحة مطوّري ${spec.labelEn}. افتح Settings > Secrets واستبدل القيمة هناك ثم أعد المحاولة.`,
      configHintEn: `Placeholder text was detected in ${offendingVarsEn}. Open Settings > Secrets and replace it with the real value from ${spec.labelEn}.`,
    };
  }

  if (
    provider === 'google' &&
    (!/\.apps\.googleusercontent\.com$/i.test(clientId) || clientId.length < 30)
  ) {
    return {
      configured: false,
      clientId,
      clientSecret,
      configIssue: 'format',
      configHintAr: `قيمة GOOGLE_CLIENT_ID غير صالحة؛ يجب أن تكون معرّف Google OAuth حقيقي ينتهي بـ .apps.googleusercontent.com. حدّثها في Settings > Secrets ثم أعد المحاولة.`,
      configHintEn: `GOOGLE_CLIENT_ID appears invalid; it must be a real Google OAuth Client ID ending with .apps.googleusercontent.com.`,
    };
  }

  if (clientId.length < 6 || clientSecret.length < 8) {
    return {
      configured: false,
      clientId,
      clientSecret,
      configIssue: 'format',
      configHintAr: `يبدو أن مفاتيح ${spec.labelEn} في Settings > Secrets غير مكتملة. تأكد من نسخ المعرّف والسر كاملين.`,
      configHintEn: `${spec.labelEn} credentials in Settings > Secrets look incomplete. Verify both values are copied completely.`,
    };
  }

  return {
    configured: true,
    clientId,
    clientSecret,
  };
}

export function listProviderStatuses() {
  return OAUTH_PROVIDER_KEYS.map((key) => {
    const spec = OAUTH_PROVIDERS[key];
    const creds = getProviderCredentials(key);
    return {
      key,
      labelEn: spec.labelEn,
      labelAr: spec.labelAr,
      configured: creds.configured,
      ...(creds.configIssue ? { configIssue: creds.configIssue } : {}),
      ...(creds.configHintAr ? { configHintAr: creds.configHintAr } : {}),
      callbackUrl: getProviderCallbackUrl(key),
      requiredEnv: [spec.clientIdEnv, spec.clientSecretEnv],
      docsUrl: spec.docsUrl,
    };
  });
}

// ── Cookies & Browser-Bound CSRF State (OAuth 2.0 RFC 6749 §10.12) ────────

export const AUTH_SESSION_COOKIE_NAME = 'smax_auth_session';
export const OAUTH_STATE_COOKIE_NAME = 'oauth_state_nonce';

export function parseCookieHeader(header: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!header) return out;
  for (const part of header.split(';')) {
    const eq = part.indexOf('=');
    if (eq <= 0) continue;
    const key = part.slice(0, eq).trim();
    const val = part.slice(eq + 1).trim();
    if (!key) continue;
    try {
      out[key] = decodeURIComponent(val);
    } catch {
      out[key] = val;
    }
  }
  return out;
}

const STATE_TTL_MS = 10 * 60 * 1000;
const MAX_PENDING_STATES = 1000;

interface PendingOAuthState {
  provider: OAuthProviderKey;
  nonceHash: string;
  codeVerifier?: string;
  expiresAt: number;
}

const globalStore = globalThis as typeof globalThis & {
  __smaxOAuthPendingStates?: Map<string, PendingOAuthState>;
};

const pendingStates = (globalStore.__smaxOAuthPendingStates ??= new Map());

function sha256Hex(value: string): string {
  return crypto.createHash('sha256').update(value, 'utf8').digest('hex');
}

function sha256Base64Url(value: string): string {
  return crypto.createHash('sha256').update(value, 'utf8').digest('base64url');
}

export function createOAuthState(provider: OAuthProviderKey): {
  state: string;
  nonce: string;
  codeChallenge?: string;
} {
  const now = Date.now();
  for (const [k, v] of pendingStates.entries()) {
    if (v.expiresAt <= now) pendingStates.delete(k);
  }
  while (pendingStates.size >= MAX_PENDING_STATES) {
    const oldest = pendingStates.keys().next().value;
    if (!oldest) break;
    pendingStates.delete(oldest);
  }

  const state = crypto.randomBytes(32).toString('hex');
  const nonce = crypto.randomBytes(32).toString('hex');
  const spec = OAUTH_PROVIDERS[provider];
  const codeVerifier = spec.supportsPkce ? crypto.randomBytes(32).toString('base64url') : undefined;
  const codeChallenge = codeVerifier ? sha256Base64Url(codeVerifier) : undefined;

  pendingStates.set(state, {
    provider,
    nonceHash: sha256Hex(nonce),
    codeVerifier,
    expiresAt: now + STATE_TTL_MS,
  });

  return { state, nonce, codeChallenge };
}

export function consumeOAuthState(
  provider: OAuthProviderKey,
  incomingState: string | undefined,
  cookieNonce: string | undefined,
): { ok: true; codeVerifier?: string } | { ok: false } {
  if (!incomingState || !cookieNonce) return { ok: false };
  const entry = pendingStates.get(incomingState);
  if (!entry) return { ok: false };
  pendingStates.delete(incomingState); // Single-use
  if (entry.expiresAt <= Date.now()) return { ok: false };
  if (entry.provider !== provider) return { ok: false };

  const expected = Buffer.from(entry.nonceHash, 'utf8');
  const actual = Buffer.from(sha256Hex(cookieNonce), 'utf8');
  if (expected.length !== actual.length || !crypto.timingSafeEqual(expected, actual)) {
    return { ok: false };
  }
  return { ok: true, codeVerifier: entry.codeVerifier };
}

export function buildAuthorizeUrl(provider: OAuthProviderKey): {
  url: string;
  nonce: string;
} {
  const spec = OAUTH_PROVIDERS[provider];
  const creds = getProviderCredentials(provider);
  const { state, nonce, codeChallenge } = createOAuthState(provider);
  const params = new URLSearchParams({
    client_id: creds.clientId,
    redirect_uri: getProviderCallbackUrl(provider),
    response_type: 'code',
    scope: spec.scope,
    state,
  });
  if (provider === 'google') {
    params.set('prompt', 'select_account');
    params.set('access_type', 'online');
  }
  if (provider === 'apple') {
    params.set('response_mode', 'form_post');
  }
  if (provider === 'microsoft') {
    params.set('prompt', 'select_account');
  }
  if (codeChallenge) {
    params.set('code_challenge', codeChallenge);
    params.set('code_challenge_method', 'S256');
  }
  return { url: `${spec.authorizeUrl}?${params.toString()}`, nonce };
}

function decodeJwtPayload(jwt: string): Record<string, unknown> | null {
  try {
    const parts = jwt.split('.');
    if (parts.length !== 3) return null;
    const raw = Buffer.from(parts[1], 'base64url').toString('utf-8');
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

export interface ExchangedOAuthProfile {
  provider: OAuthProviderKey;
  providerUserId: string;
  name: string;
  email?: string;
  emailVerified?: boolean;
  avatarUrl?: string;
}

export async function exchangeCodeForProfile(params: {
  provider: OAuthProviderKey;
  code: string;
  codeVerifier?: string;
  appleUserJson?: string;
}): Promise<ExchangedOAuthProfile> {
  const { provider, code, codeVerifier, appleUserJson } = params;
  const spec = OAUTH_PROVIDERS[provider];
  const creds = getProviderCredentials(provider);
  if (!creds.configured) {
    throw new Error(`Provider ${provider} is not configured`);
  }

  const body = new URLSearchParams({
    grant_type: 'authorization_code',
    client_id: creds.clientId,
    client_secret: creds.clientSecret,
    code,
    redirect_uri: getProviderCallbackUrl(provider),
  });
  if (codeVerifier) {
    body.set('code_verifier', codeVerifier);
  }

  const tokenResp = await fetch(spec.tokenUrl, {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body,
    signal: AbortSignal.timeout(12_000),
  });

  const tokenText = await tokenResp.text();
  let tokenJson: Record<string, unknown> = {};
  try {
    tokenJson = JSON.parse(tokenText) as Record<string, unknown>;
  } catch {
    throw new Error(`Invalid token response from ${provider}`);
  }

  if (!tokenResp.ok || tokenJson.error) {
    const msg =
      typeof tokenJson.error_description === 'string'
        ? tokenJson.error_description
        : typeof tokenJson.error === 'string'
          ? tokenJson.error
          : `Token exchange failed (${tokenResp.status})`;
    throw new Error(msg);
  }

  const accessToken = typeof tokenJson.access_token === 'string' ? tokenJson.access_token : '';
  const idToken = typeof tokenJson.id_token === 'string' ? tokenJson.id_token : '';

  if (provider === 'google') {
    const claims = idToken ? decodeJwtPayload(idToken) : null;
    if (claims && typeof claims.sub === 'string') {
      return {
        provider: 'google',
        providerUserId: claims.sub,
        name: typeof claims.name === 'string' ? claims.name : typeof claims.email === 'string' ? claims.email : 'Google User',
        email: typeof claims.email === 'string' ? claims.email : undefined,
        emailVerified: Boolean(claims.email_verified),
        avatarUrl: typeof claims.picture === 'string' ? claims.picture : undefined,
      };
    }
    const infoResp = await fetch('https://openidconnect.googleapis.com/v1/userinfo', {
      headers: { Authorization: `Bearer ${accessToken}` },
      signal: AbortSignal.timeout(12_000),
    });
    if (!infoResp.ok) throw new Error('Failed to fetch Google profile');
    const info = (await infoResp.json()) as Record<string, unknown>;
    if (typeof info.sub !== 'string') throw new Error('Invalid Google profile');
    return {
      provider: 'google',
      providerUserId: info.sub,
      name: typeof info.name === 'string' ? info.name : 'Google User',
      email: typeof info.email === 'string' ? info.email : undefined,
      emailVerified: Boolean(info.email_verified),
      avatarUrl: typeof info.picture === 'string' ? info.picture : undefined,
    };
  }

  if (provider === 'apple') {
    // Apple returns id_token signed directly from appleid.apple.com over TLS token exchange
    const claims = idToken ? decodeJwtPayload(idToken) : null;
    if (!claims || typeof claims.sub !== 'string') {
      throw new Error('Missing Apple identity token');
    }
    let displayName = '';
    if (appleUserJson) {
      try {
        const parsed = JSON.parse(appleUserJson) as { name?: { firstName?: string; lastName?: string } };
        displayName = [parsed.name?.firstName, parsed.name?.lastName].filter(Boolean).join(' ').trim();
      } catch {
        // ignore optional Apple name payload
      }
    }
    const email = typeof claims.email === 'string' ? claims.email : undefined;
    const emailVerified = claims.email_verified === true || claims.email_verified === 'true';
    return {
      provider: 'apple',
      providerUserId: claims.sub,
      name: displayName || (email ? email.split('@')[0] : 'Apple User'),
      email,
      emailVerified,
    };
  }

  if (provider === 'microsoft') {
    const claims = idToken ? decodeJwtPayload(idToken) : null;
    let oid = typeof claims?.oid === 'string' ? claims.oid : typeof claims?.sub === 'string' ? claims.sub : '';
    let name = typeof claims?.name === 'string' ? claims.name : '';
    let email =
      typeof claims?.email === 'string'
        ? claims.email
        : typeof claims?.preferred_username === 'string'
          ? claims.preferred_username
          : undefined;

    if (accessToken) {
      try {
        const graphResp = await fetch('https://graph.microsoft.com/v1.0/me', {
          headers: { Authorization: `Bearer ${accessToken}` },
          signal: AbortSignal.timeout(12_000),
        });
        if (graphResp.ok) {
          const g = (await graphResp.json()) as Record<string, unknown>;
          if (!oid && typeof g.id === 'string') oid = g.id;
          if (!name && typeof g.displayName === 'string') name = g.displayName;
          if (!email) {
            email =
              typeof g.mail === 'string'
                ? g.mail
                : typeof g.userPrincipalName === 'string'
                  ? g.userPrincipalName
                  : undefined;
          }
        }
      } catch {
        // fallback to id_token claims from direct TLS exchange
      }
    }
    if (!oid) throw new Error('Invalid Microsoft profile');
    return {
      provider: 'microsoft',
      providerUserId: oid,
      name: name || (email ? email.split('@')[0] : 'Microsoft User'),
      email,
      emailVerified: Boolean(email),
    };
  }

  // GitHub
  const userResp = await fetch('https://api.github.com/user', {
    headers: {
      Authorization: `Bearer ${accessToken}`,
      Accept: 'application/vnd.github+json',
      'User-Agent': 'smax-app',
    },
    signal: AbortSignal.timeout(12_000),
  });
  if (!userResp.ok) throw new Error('Failed to fetch GitHub profile');
  const ghUser = (await userResp.json()) as Record<string, unknown>;
  if (ghUser.id === undefined || ghUser.id === null) throw new Error('Invalid GitHub user profile');

  let email = typeof ghUser.email === 'string' && ghUser.email ? ghUser.email : undefined;
  let emailVerified = false;
  if (!email) {
    try {
      const emailResp = await fetch('https://api.github.com/user/emails', {
        headers: {
          Authorization: `Bearer ${accessToken}`,
          Accept: 'application/vnd.github+json',
          'User-Agent': 'smax-app',
        },
        signal: AbortSignal.timeout(12_000),
      });
      if (emailResp.ok) {
        const list = (await emailResp.json()) as Array<{
          email?: string;
          primary?: boolean;
          verified?: boolean;
        }>;
        const primary = list.find((e) => e.primary && e.verified) || list.find((e) => e.verified) || list[0];
        if (primary?.email) {
          email = primary.email;
          emailVerified = Boolean(primary.verified);
        }
      }
    } catch {
      // email optional
    }
  } else {
    emailVerified = true;
  }

  return {
    provider: 'github',
    providerUserId: String(ghUser.id),
    name:
      (typeof ghUser.name === 'string' && ghUser.name.trim()) ||
      (typeof ghUser.login === 'string' && ghUser.login) ||
      'GitHub User',
    email,
    emailVerified,
    avatarUrl: typeof ghUser.avatar_url === 'string' ? ghUser.avatar_url : undefined,
  };
}

export function renderOAuthCallbackHtml(
  success: boolean,
  provider: string,
  errorMessage?: string,
): string {
  const payload = success
    ? { type: 'OAUTH_AUTH_SUCCESS', provider }
    : { type: 'OAUTH_AUTH_ERROR', provider, error: errorMessage || 'Authentication failed' };
  const safeJson = JSON.stringify(payload).replace(/</g, '\\u003c');
  const statusText = success
    ? 'تم تسجيل الدخول بنجاح. سيتم إغلاق هذه النافذة تلقائياً...'
    : 'تعذر إتمام تسجيل الدخول. يمكنك إغلاق هذه النافذة والمحاولة مرة أخرى.';

  return `<!doctype html>
<html lang="ar" dir="rtl">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width,initial-scale=1" />
    <title>تسجيل الدخول</title>
    <style>
      body{font-family:system-ui,-apple-system,sans-serif;background:#0f172a;color:#f8fafc;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0;padding:24px;text-align:center}
      .card{max-width:360px;background:#1e293b;border:1px solid #334155;border-radius:16px;padding:24px}
      p{font-size:14px;line-height:1.7;margin:0}
    </style>
  </head>
  <body>
    <div class="card"><p>${statusText}</p></div>
    <script>
      (function () {
        var msg = ${safeJson};
        if (window.opener) {
          window.opener.postMessage(msg, window.location.origin);
          window.close();
        } else {
          window.location.href = '/';
        }
      })();
    </script>
  </body>
</html>`;
}
