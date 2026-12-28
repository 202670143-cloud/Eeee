import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  Check,
  Copy,
  ExternalLink,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
  ShieldCheck,
  User,
  UserCheck,
  UserRound,
  X,
} from 'lucide-react';
import {
  fetchAuthProviders,
  fetchCurrentAuthUser,
  isTrustedOAuthOrigin,
  loginAsServerGuest,
  loginWithEmail,
  registerWithEmail,
  requestOAuthStartUrl,
  type OAuthProviderKey,
  type OAuthProviderStatus,
} from '../core/authClient.ts';
import type { AuthSession } from '../core/subscription.ts';

interface AuthScreenProps {
  language?: 'ar' | 'en';
  cloudMode?: boolean;
  onAuthenticated: (session: AuthSession) => void;
  onBack?: () => void;
}

interface ProviderSetupNotice {
  provider: OAuthProviderKey;
  label: string;
  callbackUrl: string;
  requiredEnv: string[];
  docsUrl: string;
  configIssue?: 'missing' | 'placeholder' | 'format';
  reason?: string;
}

const DEFAULT_OAUTH_ORDER: OAuthProviderKey[] = ['google', 'apple', 'microsoft', 'github'];

function ProviderIcon({ provider }: { provider: OAuthProviderKey }) {
  if (provider === 'google') {
    return (
      <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0" aria-hidden="true">
        <path
          fill="#4285F4"
          d="M23.745 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-8.97Z"
        />
        <path
          fill="#34A853"
          d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
        />
        <path
          fill="#FBBC05"
          d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
        />
        <path
          fill="#EA4335"
          d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
        />
      </svg>
    );
  }
  if (provider === 'apple') {
    return (
      <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0 fill-current" aria-hidden="true">
        <path d="M16.365 1.43c0 1.14-.493 2.27-1.177 3.08-.744.9-1.99 1.57-2.987 1.57-.12 0-.23-.02-.3-.03-.01-.06-.04-.22-.04-.39 0-1.15.572-2.27 1.206-2.98.804-.94 2.142-1.64 3.248-1.68.03.13.05.28.05.43Zm4.565 15.71c-.03.07-.463 1.58-1.518 3.12-.945 1.34-1.94 2.71-3.43 2.71-1.517 0-1.9-.88-3.63-.88-1.698 0-2.302.91-3.67.91-1.377 0-2.332-1.26-3.428-2.8-1.287-1.82-2.323-4.63-2.323-7.28 0-4.28 2.797-6.55 5.552-6.55 1.448 0 2.675.95 3.6.95.865 0 2.222-1.01 3.902-1.01.613 0 2.886.06 4.374 2.19-.13.09-2.383 1.37-2.383 4.19 0 3.26 2.854 4.42 2.955 4.45Z" />
      </svg>
    );
  }
  if (provider === 'microsoft') {
    return (
      <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0" aria-hidden="true">
        <path fill="#F25022" d="M1 1h10.5v10.5H1z" />
        <path fill="#7FBA00" d="M12.5 1H23v10.5H12.5z" />
        <path fill="#00A4EF" d="M1 12.5h10.5V23H1z" />
        <path fill="#FFB900" d="M12.5 12.5H23V23H12.5z" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0 fill-current" aria-hidden="true">
      <path d="M12 .5a12 12 0 0 0-3.793 23.385c.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61-.546-1.387-1.333-1.756-1.333-1.756-1.09-.745.083-.729.083-.729 1.205.085 1.84 1.237 1.84 1.237 1.07 1.834 2.807 1.304 3.492.997.108-.775.418-1.305.762-1.605-2.665-.305-5.467-1.334-5.467-5.931 0-1.31.468-2.381 1.235-3.221-.124-.303-.535-1.524.117-3.176 0 0 1.008-.322 3.301 1.23a11.49 11.49 0 0 1 6.003 0c2.29-1.552 3.297-1.23 3.297-1.23.653 1.652.242 2.873.118 3.176.77.84 1.233 1.911 1.233 3.221 0 4.61-2.807 5.624-5.479 5.921.43.372.823 1.102.823 2.222 0 1.606-.014 2.898-.014 3.293 0 .322.216.694.825.576A12 12 0 0 0 12 .5Z" />
    </svg>
  );
}

const PROVIDER_LABELS: Record<OAuthProviderKey, string> = {
  google: 'Google',
  apple: 'Apple',
  microsoft: 'Microsoft',
  github: 'GitHub',
};

export const AuthScreen: React.FC<AuthScreenProps> = ({
  language = 'ar',
  cloudMode = false,
  onAuthenticated,
  onBack,
}) => {
  const isAr = language === 'ar';
  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [guestLoading, setGuestLoading] = useState(false);
  const [oauthBusy, setOauthBusy] = useState<OAuthProviderKey | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [providerStatuses, setProviderStatuses] = useState<Record<string, OAuthProviderStatus>>({});
  const [setupNotice, setSetupNotice] = useState<ProviderSetupNotice | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const popupRef = useRef<Window | null>(null);
  const pollTimerRef = useRef<number | null>(null);

  const stopPolling = () => {
    if (pollTimerRef.current !== null) {
      window.clearInterval(pollTimerRef.current);
      pollTimerRef.current = null;
    }
  };

  useEffect(() => {
    let active = true;
    void fetchAuthProviders().then((data) => {
      if (!active || !data?.oauth) return;
      const map: Record<string, OAuthProviderStatus> = {};
      for (const item of data.oauth) {
        map[item.key] = item;
      }
      setProviderStatuses(map);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const completeFromServer = async () => {
      const user = await fetchCurrentAuthUser();
      if (user) {
        onAuthenticated(user);
      } else {
        setError(
          isAr
            ? 'تعذر استرجاع جلسة الحساب بعد المصادقة. تأكد من السماح بملفات تعريف الارتباط وحاول مجدداً.'
            : 'Could not load session after authentication. Please allow cookies and try again.',
        );
      }
    };

    const handleMessage = (event: MessageEvent) => {
      if (!isTrustedOAuthOrigin(event.origin)) return;
      if (!popupRef.current || event.source !== popupRef.current) return;

      if (event.data?.type === 'OAUTH_AUTH_SUCCESS') {
        stopPolling();
        popupRef.current = null;
        setOauthBusy(null);
        setError(null);
        void completeFromServer();
      } else if (event.data?.type === 'OAUTH_AUTH_ERROR') {
        stopPolling();
        popupRef.current = null;
        setOauthBusy(null);
        setError(
          typeof event.data?.error === 'string' && event.data.error
            ? event.data.error
            : isAr
              ? 'فشل تسجيل الدخول عبر المزود الخارجي.'
              : 'External sign-in failed.',
        );
      }
    };

    window.addEventListener('message', handleMessage);
    return () => {
      window.removeEventListener('message', handleMessage);
      stopPolling();
    };
  }, [isAr, onAuthenticated]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSetupNotice(null);
    setSubmitting(true);
    try {
      if (mode === 'signup') {
        const res = await registerWithEmail({ name, email, password });
        if (!res.ok) {
          setError(res.error);
          return;
        }
        onAuthenticated(res.session);
        return;
      }

      const res = await loginWithEmail({ email, password });
      if (!res.ok) {
        setError(res.error);
        return;
      }
      onAuthenticated(res.session);
    } finally {
      setSubmitting(false);
    }
  };

  const handleOAuthClick = async (provider: OAuthProviderKey) => {
    setError(null);
    setSetupNotice(null);
    setOauthBusy(provider);

    const startRes = await requestOAuthStartUrl(provider);
    if (!startRes.ok) {
      setOauthBusy(null);
      if (!startRes.configured) {
        const fallbackCallback =
          startRes.callbackUrl && !startRes.callbackUrl.includes('localhost:3000')
            ? startRes.callbackUrl
            : `${window.location.origin}/auth/callback/${provider}`;
        setSetupNotice({
          provider,
          label: PROVIDER_LABELS[provider],
          callbackUrl: fallbackCallback,
          requiredEnv: startRes.requiredEnv || [],
          docsUrl: startRes.docsUrl || '',
          configIssue: startRes.configIssue,
          reason: startRes.error,
        });
      } else {
        setError(startRes.error);
      }
      return;
    }

    const popup = window.open(
      startRes.url,
      `smax_oauth_${provider}`,
      'width=560,height=700,noopener=no',
    );
    if (!popup) {
      setOauthBusy(null);
      setError(
        isAr
          ? 'تم حظر النافذة المنبثقة. يرجى السماح بالنوافذ المنبثقة لهذا الموقع لإكمال تسجيل الدخول.'
          : 'Popup blocked. Please allow popups for this site to continue.',
      );
      return;
    }

    popupRef.current = popup;
    stopPolling();
    pollTimerRef.current = window.setInterval(async () => {
      if (!popup.closed) return;
      stopPolling();
      popupRef.current = null;
      setOauthBusy(null);
      // Check server session in case COOP severed window.opener
      const user = await fetchCurrentAuthUser();
      if (user) {
        onAuthenticated(user);
      }
    }, 500);
  };

  const handleGuestContinue = async () => {
    setError(null);
    setSetupNotice(null);
    setGuestLoading(true);
    try {
      const res = await loginAsServerGuest();
      if (!res.ok) {
        setError(res.error);
        return;
      }
      onAuthenticated(res.session);
    } finally {
      setGuestLoading(false);
    }
  };

  const copyText = (key: string, val: string) => {
    navigator.clipboard?.writeText(val).catch(() => {});
    setCopiedKey(key);
    window.setTimeout(() => setCopiedKey((c) => (c === key ? null : c)), 1600);
  };

  const anyBusy = submitting || guestLoading || oauthBusy !== null;

  return (
    <div
      dir={isAr ? 'rtl' : 'ltr'}
      className="min-h-screen w-full bg-[#F7F9FC] dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col justify-between px-4 py-6 sm:py-10 pt-[calc(1.5rem+env(safe-area-inset-top,0px))] pb-[calc(1.5rem+env(safe-area-inset-bottom,0px))]"
    >
      <div className="w-full max-w-md mx-auto my-auto space-y-5">
        {/* Header Brand */}
        <div className="text-center space-y-2.5">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-sky-600 text-white flex items-center justify-center shadow-md shadow-sky-600/20">
            <BookOpen className="w-7 h-7" />
          </div>
          <div className="space-y-1">
            <h1 className="text-2xl font-bold font-display tracking-tight text-slate-900 dark:text-white">
              {cloudMode
                ? isAr
                  ? 'تسجيل الدخول للحساب'
                  : 'Sign In to Your Account'
                : isAr
                  ? 'مرحباً بك في smax'
                  : 'Welcome to smax'}
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
              {isAr
                ? 'مصادقة حقيقية ومشفّرة عبر الخادم باستخدام البريد الإلكتروني أو مزوّدي الهوية العالميين أو الدخول كزائر.'
                : 'Real server-verified authentication via Email, Google, Apple, Microsoft, GitHub, or Guest.'}
            </p>
          </div>
        </div>

        {/* Auth Card */}
        <div className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 shadow-sm space-y-4">
          {/* OAuth Providers Grid */}
          <div className="space-y-2">
            <div className="grid grid-cols-2 gap-2">
              {DEFAULT_OAUTH_ORDER.map((providerKey) => {
                const status = providerStatuses[providerKey];
                const isLoading = oauthBusy === providerKey;
                const label = PROVIDER_LABELS[providerKey];
                return (
                  <button
                    key={providerKey}
                    type="button"
                    disabled={anyBusy}
                    onClick={() => void handleOAuthClick(providerKey)}
                    className={`min-h-11 px-3 rounded-xl border text-xs sm:text-[13px] font-semibold flex items-center justify-center gap-2 transition cursor-pointer disabled:opacity-60 ${
                      providerKey === 'apple'
                        ? 'border-slate-900 dark:border-slate-100 bg-slate-900 dark:bg-white text-white dark:text-slate-900 hover:bg-slate-800 dark:hover:bg-slate-100'
                        : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/70 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-100'
                    }`}
                    title={
                      status && !status.configured
                        ? isAr
                          ? `اضغط لعرض خطوات تفعيل ${label}`
                          : `Click to see setup steps for ${label}`
                        : isAr
                          ? `المتابعة بحساب ${label}`
                          : `Continue with ${label}`
                    }
                  >
                    {isLoading ? (
                      <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                    ) : (
                      <ProviderIcon provider={providerKey} />
                    )}
                    <span>{label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Inline OAuth Provider Setup Card (shown only when clicked provider has no secrets yet) */}
          {setupNotice && (
            <div className="rounded-xl border border-amber-300 dark:border-amber-700/60 bg-amber-50/80 dark:bg-amber-950/30 p-3.5 space-y-2.5 text-xs">
              <div className="flex items-start justify-between gap-2">
                <div className="font-bold text-amber-900 dark:text-amber-200">
                  {isAr
                    ? `يتطلب تفعيل تسجيل الدخول الحقيقي عبر ${setupNotice.label}`
                    : `Setup required for real ${setupNotice.label} sign-in`}
                </div>
                <button
                  type="button"
                  onClick={() => setSetupNotice(null)}
                  className="text-amber-700 dark:text-amber-300 hover:text-amber-950 cursor-pointer"
                  aria-label={isAr ? 'إغلاق' : 'Close'}
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <p className="text-amber-900/90 dark:text-amber-100/80 leading-relaxed">
                {setupNotice.configIssue === 'placeholder' || setupNotice.configIssue === 'format'
                  ? setupNotice.reason
                  : isAr
                    ? 'لا توجد مفاتيح OAuth مضافة لهذا المزوّد بعد. لمنع أي تسجيل دخول وهمي، أضف رابط الاستدعاء والمفاتيح التالية في لوحة المطوّر وفي Settings > Secrets:'
                    : 'No OAuth keys are configured for this provider yet. Add the callback URL and secrets below in your developer console and Settings > Secrets:'}
              </p>

              <div className="space-y-1.5">
                <div className="font-semibold text-amber-900 dark:text-amber-200">
                  {isAr ? 'رابط الاستدعاء (Callback URL):' : 'Callback URL:'}
                </div>
                <div className="flex items-center gap-1.5 bg-white dark:bg-slate-900 border border-amber-200 dark:border-amber-800 rounded-lg px-2.5 py-1.5">
                  <code className="flex-1 text-[11px] font-mono truncate text-slate-800 dark:text-slate-100" dir="ltr">
                    {setupNotice.callbackUrl}
                  </code>
                  <button
                    type="button"
                    onClick={() => copyText('cb', setupNotice.callbackUrl)}
                    className="p-1 text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer shrink-0"
                    title={isAr ? 'نسخ الرابط' : 'Copy URL'}
                  >
                    {copiedKey === 'cb' ? (
                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>
              </div>

              {setupNotice.requiredEnv.length > 0 && (
                <div className="space-y-1">
                  <div className="font-semibold text-amber-900 dark:text-amber-200">
                    {isAr ? 'أسماء المتغيرات المطلوبة في Secrets:' : 'Required Secrets:'}
                  </div>
                  <div className="flex flex-wrap gap-1.5" dir="ltr">
                    {setupNotice.requiredEnv.map((envName) => (
                      <button
                        key={envName}
                        type="button"
                        onClick={() => copyText(envName, envName)}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-white dark:bg-slate-900 border border-amber-200 dark:border-amber-800 font-mono text-[10.5px] text-slate-800 dark:text-slate-100 cursor-pointer"
                      >
                        <span>{envName}</span>
                        {copiedKey === envName ? (
                          <Check className="w-3 h-3 text-emerald-600" />
                        ) : (
                          <Copy className="w-3 h-3 text-slate-400" />
                        )}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {setupNotice.docsUrl && (
                <a
                  href={setupNotice.docsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-900 dark:text-amber-200 hover:underline pt-0.5"
                >
                  <span>
                    {isAr ? `فتح بوابة مطوّري ${setupNotice.label}` : `Open ${setupNotice.label} Developer Portal`}
                  </span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              )}
            </div>
          )}

          {/* Divider */}
          <div className="relative flex items-center py-0.5">
            <div className="flex-1 border-t border-slate-200 dark:border-slate-800" />
            <span className="px-3 text-[11px] font-medium text-slate-400">
              {isAr ? 'أو بالبريد الإلكتروني وكلمة المرور' : 'or with email & password'}
            </span>
            <div className="flex-1 border-t border-slate-200 dark:border-slate-800" />
          </div>

          {/* Login / Sign Up Switcher */}
          <div
            role="tablist"
            className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800/80"
          >
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'login'}
              onClick={() => {
                setMode('login');
                setError(null);
              }}
              className={`min-h-10 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                mode === 'login'
                  ? 'bg-white dark:bg-slate-900 text-sky-700 dark:text-sky-400 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              {isAr ? 'تسجيل الدخول' : 'Sign In'}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'signup'}
              onClick={() => {
                setMode('signup');
                setError(null);
              }}
              className={`min-h-10 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                mode === 'signup'
                  ? 'bg-white dark:bg-slate-900 text-sky-700 dark:text-sky-400 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              {isAr ? 'إنشاء حساب حقيقي' : 'Create Account'}
            </button>
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-xl border border-rose-200 dark:border-rose-800/80 bg-rose-50 dark:bg-rose-950/40 px-3 py-2.5 flex items-start gap-2 text-xs text-rose-800 dark:text-rose-200"
            >
              <AlertCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-3">
            {mode === 'signup' && (
              <label className="block space-y-1">
                <span className="text-xs font-semibold text-slate-700 dark:text-slate-300 block">
                  {isAr ? 'الاسم الكامل' : 'Full Name'}
                </span>
                <div className="relative">
                  <User className="w-4 h-4 text-slate-400 absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder={isAr ? 'مثال: أحمد محمد' : 'e.g. Ahmed Mohammed'}
                    required
                    minLength={2}
                    autoComplete="name"
                    className="w-full min-h-11 ps-9 pe-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm outline-none focus:border-sky-500"
                  />
                </div>
              </label>
            )}

            <label className="block space-y-1">
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-300 block">
                {isAr ? 'البريد الإلكتروني' : 'Email Address'}
              </span>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="email"
                  dir="ltr"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="student@example.com"
                  required
                  autoComplete="email"
                  className="w-full min-h-11 ps-9 pe-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm outline-none focus:border-sky-500"
                />
              </div>
            </label>

            <label className="block space-y-1">
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-300 block">
                {isAr ? 'كلمة المرور' : 'Password'}
              </span>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={mode === 'signup' ? (isAr ? '8 أحرف على الأقل' : 'At least 8 characters') : '••••••••'}
                  required
                  minLength={mode === 'signup' ? 8 : 1}
                  autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                  className="w-full min-h-11 ps-9 pe-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm outline-none focus:border-sky-500"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((p) => !p)}
                  aria-label={
                    showPassword
                      ? isAr
                        ? 'إخفاء كلمة المرور'
                        : 'Hide password'
                      : isAr
                        ? 'إظهار كلمة المرور'
                        : 'Show password'
                  }
                  className="absolute end-0 inset-y-0 w-10 flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </label>

            <button
              type="submit"
              disabled={anyBusy}
              className="w-full min-h-11 rounded-xl bg-sky-600 hover:bg-sky-700 active:scale-[0.99] disabled:opacity-60 text-white text-sm font-bold flex items-center justify-center gap-2 transition cursor-pointer shadow-xs"
            >
              {submitting ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <UserCheck className="w-4 h-4" />
              )}
              <span>
                {mode === 'signup'
                  ? isAr
                    ? 'إنشاء الحساب والمتابعة'
                    : 'Create Account'
                  : isAr
                    ? 'تسجيل الدخول'
                    : 'Sign In'}
              </span>
            </button>
          </form>

          {/* Security Note */}
          <div className="flex items-center justify-center gap-2 text-[11px] text-slate-500 dark:text-slate-400 pt-1">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span>
              {isAr
                ? 'تشفير حقيقي لكلمات المرور (scrypt) · جلسات محمية عبر الخادم'
                : 'Real scrypt password hashing · Server-verified sessions'}
            </span>
          </div>
        </div>

        {/* Continue as Guest (Real Server Guest Account) */}
        <div className="space-y-2">
          <button
            type="button"
            disabled={anyBusy}
            onClick={() => void handleGuestContinue()}
            className="w-full min-h-12 px-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white/85 dark:bg-slate-900/85 hover:bg-white dark:hover:bg-slate-900 disabled:opacity-60 text-slate-700 dark:text-slate-200 text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 shadow-xs transition cursor-pointer"
          >
            {guestLoading ? (
              <Loader2 className="w-4 h-4 animate-spin text-slate-500 shrink-0" />
            ) : (
              <UserRound className="w-4 h-4 text-slate-500 dark:text-slate-400 shrink-0" />
            )}
            <span>
              {isAr ? 'المتابعة كزائر (حساب ضيف مؤقت)' : 'Continue as Guest'}
            </span>
          </button>
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              className="w-full min-h-10 px-4 rounded-xl text-xs font-semibold text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 transition cursor-pointer"
            >
              {isAr ? 'إلغاء والعودة' : 'Cancel and go back'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
