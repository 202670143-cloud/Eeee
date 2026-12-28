import {
  clearAuthSession,
  saveAuthSession,
  type AuthProvider,
  type AuthSession,
} from './subscription.ts';

export type OAuthProviderKey = 'google' | 'apple' | 'microsoft' | 'github';

export type OAuthConfigIssue = 'missing' | 'placeholder' | 'format';

export interface OAuthProviderStatus {
  key: OAuthProviderKey;
  labelEn: string;
  labelAr: string;
  configured: boolean;
  configIssue?: OAuthConfigIssue;
  configHintAr?: string;
  callbackUrl: string;
  requiredEnv: string[];
  docsUrl: string;
}

export interface ServerAuthProvidersResponse {
  email: boolean;
  guest: boolean;
  oauth: OAuthProviderStatus[];
}

export interface ServerAuthUser {
  id: string;
  name: string;
  email?: string;
  identifier: string;
  avatarUrl?: string;
  provider: AuthProvider;
  providers: AuthProvider[];
  isGuest: boolean;
  createdAt: string;
  lastLoginAt: string;
}

// Keep short-lived bearer token strictly in JS memory (never localStorage)
let inMemoryAuthToken: string | null = null;

export function getInMemoryAuthToken(): string | null {
  return inMemoryAuthToken;
}

export function setInMemoryAuthToken(token: string | null): void {
  inMemoryAuthToken = token && token.trim() ? token.trim() : null;
}

function getApiBase(): string {
  const base = (import.meta.env.VITE_API_BASE_URL as string | undefined) || '';
  return base.replace(/\/+$/, '');
}

export function isTrustedOAuthOrigin(origin: string): boolean {
  return origin === window.location.origin;
}

function userToAuthSession(user: ServerAuthUser): AuthSession {
  return {
    id: user.id,
    name: user.name,
    identifier: user.email || user.identifier,
    email: user.email,
    avatarUrl: user.avatarUrl,
    isGuest: user.isGuest,
    provider: user.provider,
    providers: user.providers,
    createdAt: user.createdAt,
  };
}

export async function fetchAuthProviders(): Promise<ServerAuthProvidersResponse | null> {
  try {
    const res = await fetch(`${getApiBase()}/api/auth/providers`, {
      credentials: 'include',
    });
    if (!res.ok) return null;
    return (await res.json()) as ServerAuthProvidersResponse;
  } catch {
    return null;
  }
}

export async function fetchCurrentAuthUser(): Promise<AuthSession | null> {
  try {
    const res = await fetch(`${getApiBase()}/api/auth/me`, {
      credentials: 'include',
    });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      authenticated?: boolean;
      user?: ServerAuthUser | null;
      token?: string;
    };
    if (!data.authenticated || !data.user) {
      setInMemoryAuthToken(null);
      return null;
    }
    if (data.token) setInMemoryAuthToken(data.token);
    const session = userToAuthSession(data.user);
    saveAuthSession(session);
    return session;
  } catch {
    return null;
  }
}

export async function registerWithEmail(params: {
  name: string;
  email: string;
  password: string;
}): Promise<{ ok: true; session: AuthSession } | { ok: false; error: string }> {
  try {
    const res = await fetch(`${getApiBase()}/api/auth/register`, {
      method: 'POST',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'smax',
      },
      body: JSON.stringify(params),
    });
    const data = (await res.json()) as {
      ok?: boolean;
      user?: ServerAuthUser;
      token?: string;
      error?: string;
    };
    if (!res.ok || !data.user) {
      return { ok: false, error: data.error || 'تعذر إنشاء الحساب.' };
    }
    if (data.token) setInMemoryAuthToken(data.token);
    const session = userToAuthSession(data.user);
    saveAuthSession(session);
    return { ok: true, session };
  } catch {
    return { ok: false, error: 'تعذر الاتصال بالخادم. تحقق من اتصال الإنترنت وحاول مجدداً.' };
  }
}

export async function loginWithEmail(params: {
  email: string;
  password: string;
}): Promise<{ ok: true; session: AuthSession } | { ok: false; error: string }> {
  try {
    const res = await fetch(`${getApiBase()}/api/auth/login`, {
      method: 'POST',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'smax',
      },
      body: JSON.stringify(params),
    });
    const data = (await res.json()) as {
      ok?: boolean;
      user?: ServerAuthUser;
      token?: string;
      error?: string;
    };
    if (!res.ok || !data.user) {
      return { ok: false, error: data.error || 'بيانات الدخول غير صحيحة.' };
    }
    if (data.token) setInMemoryAuthToken(data.token);
    const session = userToAuthSession(data.user);
    saveAuthSession(session);
    return { ok: true, session };
  } catch {
    return { ok: false, error: 'تعذر الاتصال بالخادم. تحقق من اتصال الإنترنت وحاول مجدداً.' };
  }
}

export async function loginAsServerGuest(
  name?: string,
): Promise<{ ok: true; session: AuthSession } | { ok: false; error: string }> {
  try {
    const res = await fetch(`${getApiBase()}/api/auth/guest`, {
      method: 'POST',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'smax',
      },
      body: JSON.stringify({ name: name?.trim() || undefined }),
    });
    const data = (await res.json()) as {
      ok?: boolean;
      user?: ServerAuthUser;
      token?: string;
      error?: string;
    };
    if (!res.ok || !data.user) {
      return { ok: false, error: data.error || 'تعذر إنشاء جلسة الزائر.' };
    }
    if (data.token) setInMemoryAuthToken(data.token);
    const session = userToAuthSession(data.user);
    saveAuthSession(session);
    return { ok: true, session };
  } catch {
    return { ok: false, error: 'تعذر الاتصال بالخادم حالياً.' };
  }
}

export async function requestOAuthStartUrl(provider: OAuthProviderKey): Promise<
  | { ok: true; url: string }
  | {
      ok: false;
      configured: boolean;
      configIssue?: OAuthConfigIssue;
      error: string;
      requiredEnv?: string[];
      callbackUrl?: string;
      docsUrl?: string;
    }
> {
  try {
    const res = await fetch(`${getApiBase()}/api/auth/oauth/${provider}/url`, {
      credentials: 'include',
    });
    const data = (await res.json()) as {
      url?: string;
      configured?: boolean;
      configIssue?: OAuthConfigIssue;
      error?: string;
      requiredEnv?: string[];
      callbackUrl?: string;
      docsUrl?: string;
    };
    if (!res.ok || !data.url) {
      return {
        ok: false,
        configured: data.configured !== false,
        configIssue: data.configIssue,
        error: data.error || 'تعذر بدء تسجيل الدخول.',
        requiredEnv: data.requiredEnv,
        callbackUrl: data.callbackUrl,
        docsUrl: data.docsUrl,
      };
    }
    return { ok: true, url: data.url };
  } catch {
    return {
      ok: false,
      configured: true,
      error: 'تعذر الاتصال بالخادم لبدء تسجيل الدخول.',
    };
  }
}

export async function logoutFromServer(): Promise<void> {
  setInMemoryAuthToken(null);
  clearAuthSession();
  try {
    await fetch(`${getApiBase()}/api/auth/logout`, {
      method: 'POST',
      credentials: 'include',
      headers: {
        'X-Requested-With': 'smax',
      },
    });
  } catch {
    // Session already cleared locally
  }
}

export function getAuthProviderDisplayName(provider: AuthProvider | undefined, isAr: boolean): string {
  switch (provider) {
    case 'google':
      return 'Google';
    case 'apple':
      return 'Apple';
    case 'microsoft':
      return 'Microsoft';
    case 'github':
      return 'GitHub';
    case 'email':
      return isAr ? 'بريد إلكتروني' : 'Email';
    case 'guest':
      return isAr ? 'حساب زائر' : 'Guest';
    case 'local':
      return isAr ? 'محلي' : 'Local';
    default:
      return isAr ? 'غير مسجّل' : 'Not signed in';
  }
}
