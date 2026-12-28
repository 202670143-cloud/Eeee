import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  createGuestUser,
  getAuthSessionById,
  loginEmailUser,
  registerEmailUser,
  revokeAuthSession,
  upsertOAuthUser,
} from '../../../server/authStore.ts';
import {
  consumeOAuthState,
  createOAuthState,
  getProviderCredentials,
  isAllowedOAuthMutationOrigin,
  listProviderStatuses,
  parseCookieHeader,
  renderOAuthCallbackHtml,
} from '../../../server/oauthProviders.ts';

let passed = 0;
function assert(cond: boolean, msg: string) {
  if (!cond) throw new Error(`FAIL [realAuthAndOAuth]: ${msg}`);
  passed++;
}

const origDir = process.env.SMAX_CLOUD_DATA_DIR;
const origAppUrl = process.env.APP_URL;
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'smax-auth-test-'));
process.env.SMAX_CLOUD_DATA_DIR = tmpDir;
process.env.APP_URL = 'https://app.example.run.app';

try {
  // 1. Register with real scrypt hashing & duplicate rejection
  const weak = registerEmailUser({ name: 'A', email: 'bad', password: '123' });
  assert(!weak.ok, 'rejects weak/invalid registration');

  const reg = registerEmailUser({
    name: 'سارة علي',
    email: 'Sara@University.EDU',
    password: 'StrongPassword#2026',
  });
  assert(reg.ok && reg.user.provider === 'email' && !reg.user.isGuest, 'real email register works');
  assert(reg.ok && reg.user.email === 'sara@university.edu', 'normalizes email lowercase');

  const dup = registerEmailUser({
    name: 'سارة 2',
    email: 'sara@university.edu',
    password: 'AnotherPassword#2026',
  });
  assert(!dup.ok && dup.code === 'exists', 'rejects duplicate email');

  // Ensure plaintext password is never persisted on disk
  const rawDisk = fs.readFileSync(path.join(tmpDir, 'auth.json'), 'utf-8');
  assert(!rawDisk.includes('StrongPassword#2026'), 'plaintext password never stored on disk');

  // 2. Login verification
  const badLogin = loginEmailUser({ email: 'sara@university.edu', password: 'WrongPassword!' });
  assert(!badLogin.ok, 'rejects wrong password');

  const goodLogin = loginEmailUser({ email: 'SARA@university.edu', password: 'StrongPassword#2026' });
  assert(goodLogin.ok && goodLogin.user.id === (reg.ok ? reg.user.id : ''), 'login verifies scrypt hash');

  // 3. Session resolution & revocation
  const resolved = goodLogin.ok ? getAuthSessionById(goodLogin.sessionId) : null;
  assert(resolved !== null && resolved.user.email === 'sara@university.edu', 'resolves valid session');
  if (goodLogin.ok) revokeAuthSession(goodLogin.sessionId);
  assert(goodLogin.ok && getAuthSessionById(goodLogin.sessionId) === null, 'revoked session rejected');

  // 4. Real server guest account
  const guest = createGuestUser();
  assert(guest.user.isGuest && guest.user.provider === 'guest' && guest.user.id.startsWith('guest_'), 'creates server guest identity');
  assert(getAuthSessionById(guest.sessionId) !== null, 'guest session resolves');

  // 5. OAuth multi-provider upsert & verified-email linking
  const linkedGoogle = upsertOAuthUser({
    provider: 'google',
    providerUserId: 'google-sub-12345',
    name: 'سارة علي',
    email: 'sara@university.edu',
    emailVerified: true,
    avatarUrl: 'https://example.com/avatar.png',
  });
  assert(reg.ok && linkedGoogle.user.id === reg.user.id, 'links verified OAuth email to existing account');
  assert(linkedGoogle.user.providers.includes('google') && linkedGoogle.user.providers.includes('email'), 'tracks linked providers');

  const appleUser = upsertOAuthUser({
    provider: 'apple',
    providerUserId: 'apple-sub-999',
    name: 'Apple Student',
    email: 'hidden@privaterelay.appleid.com',
    emailVerified: true,
  });
  assert(appleUser.user.provider === 'apple' && appleUser.user.id !== linkedGoogle.user.id, 'creates separate Apple account');

  // 6. Browser-bound single-use OAuth CSRF state & PKCE
  const { state, nonce, codeChallenge } = createOAuthState('microsoft');
  assert(Boolean(codeChallenge), 'Microsoft OAuth uses PKCE');
  assert(!consumeOAuthState('microsoft', state, 'wrong-nonce').ok, 'rejects mismatched nonce');

  const s2 = createOAuthState('github');
  const okCheck = consumeOAuthState('github', s2.state, s2.nonce);
  assert(okCheck.ok && Boolean(okCheck.codeVerifier), 'accepts matching state + nonce');
  assert(!consumeOAuthState('github', s2.state, s2.nonce).ok, 'state is strictly single-use');

  // 7. Cookie parsing, Origin CSRF check, providers list & XSS-safe callback HTML
  const cookies = parseCookieHeader('a=1; smax_auth_session=abc%20123; oauth_state_nonce=xyz');
  assert(cookies.smax_auth_session === 'abc 123' && cookies.oauth_state_nonce === 'xyz', 'parses cookies safely');

  assert(isAllowedOAuthMutationOrigin('https://app.example.run.app', 'localhost:3000'), 'allows APP_URL origin');
  assert(!isAllowedOAuthMutationOrigin('https://evil.attacker.com', 'localhost:3000'), 'blocks foreign origin');

  const providers = listProviderStatuses();
  assert(
    providers.some((p) => p.key === 'google') &&
      providers.some((p) => p.key === 'apple') &&
      providers.some((p) => p.key === 'microsoft') &&
      providers.some((p) => p.key === 'github'),
    'lists google, apple, microsoft, and github',
  );
  const cbHtml = renderOAuthCallbackHtml(false, 'google', '</script><script>alert(1)</script>');
  assert(!cbHtml.includes('</script><script>alert(1)</script>'), 'escapes </script> in callback HTML');

  // 8. Placeholder & malformed OAuth credential guards
  const origGId = process.env.GOOGLE_CLIENT_ID;
  const origGSec = process.env.GOOGLE_CLIENT_SECRET;
  try {
    process.env.GOOGLE_CLIENT_ID = 'Client ID';
    process.env.GOOGLE_CLIENT_SECRET = 'Client Secret';
    const placeholderCreds = getProviderCredentials('google');
    assert(!placeholderCreds.configured && placeholderCreds.configIssue === 'placeholder', 'rejects literal Client ID / Client Secret placeholders');

    process.env.GOOGLE_CLIENT_ID = 'not-a-google-id-123456';
    process.env.GOOGLE_CLIENT_SECRET = 'GOCSPX-ValidFakeTestSecretValue123';
    const badFormat = getProviderCredentials('google');
    assert(!badFormat.configured && badFormat.configIssue === 'format', 'rejects malformed Google client ID');

    process.env.GOOGLE_CLIENT_ID = '123456789012-abcdefghijklmnopqrstuvwxyz.apps.googleusercontent.com';
    process.env.GOOGLE_CLIENT_SECRET = 'GOCSPX-ValidFakeTestSecretValue123';
    const goodFormat = getProviderCredentials('google');
    assert(goodFormat.configured && !goodFormat.configIssue, 'accepts valid Google OAuth credential format');
  } finally {
    if (origGId === undefined) delete process.env.GOOGLE_CLIENT_ID;
    else process.env.GOOGLE_CLIENT_ID = origGId;
    if (origGSec === undefined) delete process.env.GOOGLE_CLIENT_SECRET;
    else process.env.GOOGLE_CLIENT_SECRET = origGSec;
  }

  // 9. Defensive non-string auth inputs never throw
  const badReg = registerEmailUser({
    name: null as unknown as string,
    email: 123 as unknown as string,
    password: 'StrongPassword#2026',
  });
  assert(!badReg.ok && badReg.code === 'validation', 'rejects non-string register fields safely');
  const badLog = loginEmailUser({
    email: {} as unknown as string,
    password: [] as unknown as string,
  });
  assert(!badLog.ok, 'rejects non-string login fields safely');
  const safeGuest = createGuestUser(42 as unknown as string);
  assert(safeGuest.user.isGuest && safeGuest.user.name.startsWith('طالب زائر'), 'sanitizes non-string guest name');
} finally {
  if (origDir === undefined) delete process.env.SMAX_CLOUD_DATA_DIR;
  else process.env.SMAX_CLOUD_DATA_DIR = origDir;
  if (origAppUrl === undefined) delete process.env.APP_URL;
  else process.env.APP_URL = origAppUrl;
  fs.rmSync(tmpDir, { recursive: true, force: true });
}

console.log(`realAuthAndOAuth.test.ts: ${passed} assertions passed.`);
