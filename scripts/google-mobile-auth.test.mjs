import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const auth = readFileSync(new URL('../apps/mobile/src/lib/firebaseAuth.ts', import.meta.url), 'utf8');
const screen = readFileSync(new URL('../apps/mobile/src/screens/AuthSignInScreen.tsx', import.meta.url), 'utf8');

test('mobile auth supports both Email/Password and Google provider flows', () => {
  assert.match(auth, /signInWithCredential/);
  assert.match(auth, /GoogleAuthProvider\.credential/);
  assert.match(screen, /Continue with Google/);
  assert.match(screen, /57988316448-l8fe6itv249mofm71ig5mukhpd3ivj14\.apps\.googleusercontent\.com/);
  assert.match(screen, /or use Email \/ Password/);
});

test('Google auth uses provider-specific error guidance', () => {
  assert.match(screen, /If this account uses Google/);
  assert.match(screen, /googlePromptAsync/);
  assert.match(screen, /googleResponse\?\.type !== 'success'/);
  assert.match(screen, /googleResponse\?\.type !== 'error'/);
});

test('Google iOS reversed scheme is declared in Expo configuration', () => {
  const appJson = readFileSync(new URL('../apps/mobile/app.json', import.meta.url), 'utf8');
  assert.match(appJson, /com\.googleusercontent\.apps\.57988316448-l8fe6itv249mofm71ig5mukhpd3ivj14/);
});

test('Google iOS redirect is the exact reversed-client-ID URI', () => {
  assert.match(
    screen,
    /com\.googleusercontent\.apps\.57988316448-l8fe6itv249mofm71ig5mukhpd3ivj14:\/oauthredirect/,
  );
  assert.match(screen, /redirectUri: iosRedirectUri/);
  assert.doesNotMatch(screen, /redirectUri:\s*makeRedirectUri/);
});
