import * as Crypto from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';
import {
  base64ToBytes,
  bytesToBase64,
  decryptStringAesGcm,
  encryptStringAesGcm,
  getEnvelopeConstants,
  isEncryptedEnvelope,
} from './encryptedEnvelope';

const DEK_STORAGE_KEY = 'karm_mobile_dek_v1';
const { KEY_LENGTH_BYTES, IV_LENGTH_BYTES } = getEnvelopeConstants();

let cachedKeyBytes: Uint8Array | null = null;

/**
 * Cryptographically secure salt generation backed by expo-crypto getRandomBytesAsync.
 */
export async function generateSecureSaltAsync(byteCount = 16): Promise<string> {
  const bytes = await Crypto.getRandomBytesAsync(byteCount);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

async function getOrCreateDeviceKey(): Promise<Uint8Array> {
  if (cachedKeyBytes) return cachedKeyBytes;

  const existing = await SecureStore.getItemAsync(DEK_STORAGE_KEY);
  if (existing) {
    const decoded = base64ToBytes(existing);
    if (decoded.length === KEY_LENGTH_BYTES) {
      cachedKeyBytes = decoded;
      return decoded;
    }
  }

  const fresh = await Crypto.getRandomBytesAsync(KEY_LENGTH_BYTES);
  await SecureStore.setItemAsync(DEK_STORAGE_KEY, bytesToBase64(fresh));
  cachedKeyBytes = fresh;
  return fresh;
}

/**
 * Encrypts a JSON-serializable payload with AES-256-GCM using a 256-bit key stored in
 * iOS Keychain / Android Keystore (expo-secure-store) and a fresh 96-bit CSPRNG nonce per write.
 */
export async function encryptCachePayload(value: unknown): Promise<string> {
  const key = await getOrCreateDeviceKey();
  const iv = await Crypto.getRandomBytesAsync(IV_LENGTH_BYTES);
  return encryptStringAesGcm(JSON.stringify(value), key, iv);
}

/**
 * Decrypts a stored AsyncStorage payload. If a legacy plaintext JSON value is detected,
 * returns it alongside `migratedFromPlaintext: true` so the caller can immediately re-save
 * it in encrypted form with zero data loss.
 */
export async function decryptCachePayload<T>(
  raw: string,
): Promise<{ data: T; migratedFromPlaintext: boolean }> {
  if (!isEncryptedEnvelope(raw)) {
    return {
      data: JSON.parse(raw) as T,
      migratedFromPlaintext: true,
    };
  }
  const key = await getOrCreateDeviceKey();
  const plaintext = decryptStringAesGcm(raw, key);
  return {
    data: JSON.parse(plaintext) as T,
    migratedFromPlaintext: false,
  };
}
