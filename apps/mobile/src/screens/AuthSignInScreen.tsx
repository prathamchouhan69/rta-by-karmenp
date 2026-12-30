import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { KarmIcon } from '../design/KarmIcons';
import { MOBILE_TYPOGRAPHY, type AppPalette } from '../theme';
import * as Google from 'expo-auth-session/providers/google';
import * as WebBrowser from 'expo-web-browser';
import { signInWithEmail, signInWithGoogleIdToken, signUpWithEmail } from '../lib/firebaseAuth';

WebBrowser.maybeCompleteAuthSession();
import { triggerNotificationHaptic, triggerSelectionHaptic } from '../lib/haptics';

function formatAuthError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err);
  if (raw.includes('auth/invalid-credential') || raw.includes('auth/wrong-password')) {
    return 'Email/password did not match. If this account uses Google, choose “Continue with Google” instead.';
  }
  if (raw.includes('auth/user-not-found')) {
    return 'No account found with this email. Switch to Create Account to register.';
  }
  if (raw.includes('auth/email-already-in-use')) {
    return 'An account already exists for this email. Sign in instead.';
  }
  if (raw.includes('auth/weak-password')) {
    return 'Choose a stronger password (at least 6 characters).';
  }
  if (raw.includes('auth/invalid-email')) {
    return 'Enter a valid email address.';
  }
  if (raw.includes('auth/operation-not-allowed')) {
    return 'Enable Email/Password Sign-In in the Firebase Console (Authentication → Sign-in method).';
  }
  if (raw.includes('auth/too-many-requests')) {
    return 'Too many attempts. Wait a moment and try again.';
  }
  if (raw.includes('auth/network-request-failed')) {
    return 'Network unavailable. Check your connection and try again.';
  }
  return raw || 'Sign-in failed. Please try again.';
}

export const AuthSignInScreen: React.FC<{
  palette: AppPalette;
  onAuthenticated?: () => void;
}> = ({ palette, onAuthenticated }) => {
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  // Google's iOS OAuth client only accepts its reversed-client-ID redirect URI.
  // makeRedirectUri() ignores `native` inside Expo Go, so pass the exact URI explicitly.
  const iosRedirectUri =
    'com.googleusercontent.apps.57988316448-l8fe6itv249mofm71ig5mukhpd3ivj14:/oauthredirect';
  const [googleRequest, googleResponse, googlePromptAsync] = Google.useIdTokenAuthRequest({
    iosClientId: '57988316448-l8fe6itv249mofm71ig5mukhpd3ivj14.apps.googleusercontent.com',
    androidClientId: undefined,
    webClientId: '57988316448-si0mrfpbloqjje8sg4gajbcc71q5geht.apps.googleusercontent.com',
    redirectUri: iosRedirectUri,
  });

  useEffect(() => {
    if (googleResponse?.type !== 'error') return;
    const code = String(googleResponse.params?.error ?? '');
    setError(
      code === 'access_denied' || code === 'unauthorized_client'
        ? 'Google blocked this sign-in. Add this account as a test user on the rta-by-karm OAuth consent screen.'
        : 'Google rejected the redirect URI. Verify the iOS OAuth client redirect URI in Google Cloud Console.',
    );
  }, [googleResponse]);

  useEffect(() => {
    if (googleResponse?.type !== 'success') return;
    const idToken = googleResponse.params.id_token;
    const accessToken = googleResponse.params.access_token;
    if (!idToken) {
      setError('Google did not return an ID token. Try again or use the Email/Password account.');
      return;
    }
    void (async () => {
      setBusy(true);
      setError(null);
      try {
        await signInWithGoogleIdToken(idToken, accessToken);
        triggerNotificationHaptic('success');
        onAuthenticated?.();
      } catch (err) {
        triggerNotificationHaptic('error');
        setError(formatAuthError(err));
      } finally {
        setBusy(false);
      }
    })();
  }, [googleResponse, onAuthenticated]);

  const handleSubmit = async () => {
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      setError('Enter your work email address.');
      return;
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }
    setBusy(true);
    setError(null);
    setInfo(null);
    try {
      if (mode === 'signin') {
        await signInWithEmail(cleanEmail, password);
      } else {
        await signUpWithEmail(cleanEmail, password);
        setInfo('Verification email sent. Check your inbox to confirm your role permissions.');
      }
      triggerNotificationHaptic('success');
      onAuthenticated?.();
    } catch (err) {
      triggerNotificationHaptic('error');
      setError(formatAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: palette.bg }]}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.flex}
      >
        <ScrollView
          contentContainerStyle={styles.container}
          keyboardShouldPersistTaps="handled"
        >
          <View style={[styles.badge, { backgroundColor: palette.surface, borderColor: palette.border }]}>
            <KarmIcon name="shieldCheck" size={28} color={palette.cyan} label="Secure sign-in" />
          </View>

          <Text style={[styles.title, { color: palette.textPrimary }]}>ṚTA by KARM</Text>
          <Text style={[styles.subtitle, { color: palette.textMuted }]}>
            Sign in with your Karm Enterprises account to unlock encrypted books and live sync.
          </Text>

          <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
            <View style={[styles.modeRow, { backgroundColor: palette.bg, borderColor: palette.border }]}>
              <TouchableOpacity
                style={[
                  styles.modeBtn,
                  mode === 'signin' && { backgroundColor: palette.cyan },
                ]}
                onPress={() => {
                  triggerSelectionHaptic();
                  setMode('signin');
                  setError(null);
                }}
              >
                <Text
                  style={[
                    styles.modeText,
                    { color: mode === 'signin' ? palette.onAccent : palette.textMuted },
                  ]}
                >
                  Sign In
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[
                  styles.modeBtn,
                  mode === 'signup' && { backgroundColor: palette.cyan },
                ]}
                onPress={() => {
                  triggerSelectionHaptic();
                  setMode('signup');
                  setError(null);
                }}
              >
                <Text
                  style={[
                    styles.modeText,
                    { color: mode === 'signup' ? palette.onAccent : palette.textMuted },
                  ]}
                >
                  Create Account
                </Text>
              </TouchableOpacity>
            </View>

            {mode === 'signin' ? (
              <TouchableOpacity
                disabled={!googleRequest || busy}
                onPress={() => void googlePromptAsync()}
                style={[
                  styles.googleBtn,
                  { borderColor: palette.border, backgroundColor: palette.bg, opacity: !googleRequest || busy ? 0.65 : 1 },
                ]}
              >
                <KarmIcon name="google" size={18} color={palette.textPrimary} label="Google" />
                <Text style={[styles.googleText, { color: palette.textPrimary }]}>Continue with Google</Text>
              </TouchableOpacity>
            ) : null}

            {mode === 'signin' ? (
              <Text style={[styles.orText, { color: palette.textMuted }]}>or use Email / Password</Text>
            ) : null}

            <Text style={[styles.label, { color: palette.textMuted }]}>Work Email</Text>
            <TextInput
              value={email}
              onChangeText={setEmail}
              placeholder="name@karmenterprises.in"
              placeholderTextColor={palette.textMuted}
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="email-address"
              textContentType="emailAddress"
              style={[
                styles.input,
                {
                  color: palette.textPrimary,
                  backgroundColor: palette.bg,
                  borderColor: palette.border,
                },
              ]}
            />

            <Text style={[styles.label, { color: palette.textMuted }]}>Password</Text>
            <TextInput
              value={password}
              onChangeText={setPassword}
              placeholder="Enter password"
              placeholderTextColor={palette.textMuted}
              secureTextEntry
              autoCapitalize="none"
              autoCorrect={false}
              textContentType={mode === 'signin' ? 'password' : 'newPassword'}
              onSubmitEditing={() => void handleSubmit()}
              style={[
                styles.input,
                {
                  color: palette.textPrimary,
                  backgroundColor: palette.bg,
                  borderColor: palette.border,
                },
              ]}
            />

            {error ? (
              <View style={[styles.alertBox, { borderColor: palette.rose, backgroundColor: `${palette.rose}18` }]}>
                <KarmIcon name="error" size={16} color={palette.rose} state="error" label="Error" />
                <Text style={[styles.alertText, { color: palette.rose }]}>{error}</Text>
              </View>
            ) : null}

            {info ? (
              <View style={[styles.alertBox, { borderColor: palette.emerald, backgroundColor: `${palette.emerald}18` }]}>
                <KarmIcon name="success" size={16} color={palette.emerald} state="success" label="Success" />
                <Text style={[styles.alertText, { color: palette.emerald }]}>{info}</Text>
              </View>
            ) : null}

            <TouchableOpacity
              disabled={busy}
              onPress={() => void handleSubmit()}
              style={[
                styles.submitBtn,
                { backgroundColor: palette.cyan, opacity: busy ? 0.65 : 1 },
              ]}
            >
              {busy ? (
                <ActivityIndicator color={palette.onAccent} />
              ) : (
                <Text style={[styles.submitText, { color: palette.onAccent }]}>
                  {mode === 'signin' ? 'Sign In Securely' : 'Create Account'}
                </Text>
              )}
            </TouchableOpacity>
          </View>

          <Text style={[styles.footnote, { color: palette.textMuted }]}>
            Protected by Firebase Authentication, AES-256-GCM encrypted device cache, and role-based access control.
          </Text>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1 },
  flex: { flex: 1 },
  container: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: 22,
    paddingVertical: 32,
  },
  badge: {
    width: 60,
    height: 60,
    borderRadius: 18,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
    marginBottom: 16,
  },
  title: {
    ...MOBILE_TYPOGRAPHY.pageTitle,
    textAlign: 'center',
    marginBottom: 6,
  },
  subtitle: {
    ...MOBILE_TYPOGRAPHY.supporting,
    textAlign: 'center',
    marginBottom: 24,
    lineHeight: 20,
  },
  card: {
    borderRadius: 20,
    borderWidth: 1,
    padding: 18,
    gap: 10,
  },
  modeRow: {
    flexDirection: 'row',
    borderRadius: 12,
    borderWidth: 1,
    padding: 4,
    marginBottom: 6,
  },
  modeBtn: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: 9,
    alignItems: 'center',
  },
  modeText: {
    fontSize: 13,
    fontWeight: '700',
  },
  googleBtn: {
    minHeight: 48,
    borderWidth: 1,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  googleText: {
    fontSize: 14,
    fontWeight: '700',
  },
  orText: {
    textAlign: 'center',
    fontSize: 11,
    fontWeight: '600',
  },
  label: {
    fontSize: 12,
    fontWeight: '600',
    marginTop: 4,
  },
  input: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
  },
  alertBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderRadius: 12,
    padding: 10,
    marginTop: 4,
  },
  alertText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '600',
    lineHeight: 16,
  },
  submitBtn: {
    marginTop: 8,
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  submitText: {
    fontSize: 15,
    fontWeight: '700',
  },
  footnote: {
    fontSize: 11,
    textAlign: 'center',
    marginTop: 20,
    lineHeight: 16,
  },
});
