import { gcm } from '@noble/ciphers/aes.js';

export interface EncryptedEnvelopeV1 {
  v: 1;
  alg: 'AES-256-GCM';
  iv: string; // base64, 12 bytes
  ct: string; // base64, ciphertext + 16-byte GCM auth tag
}

const KEY_LENGTH_BYTES = 32;
const IV_LENGTH_BYTES = 12;

const B64_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

export function bytesToBase64(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const b0 = bytes[i]!;
    const b1 = i + 1 < bytes.length ? bytes[i + 1]! : 0;
    const b2 = i + 2 < bytes.length ? bytes[i + 2]! : 0;
    out += B64_CHARS[b0 >> 2]!;
    out += B64_CHARS[((b0 & 0x03) << 4) | (b1 >> 4)]!;
    out += i + 1 < bytes.length ? B64_CHARS[((b1 & 0x0f) << 2) | (b2 >> 6)]! : '=';
    out += i + 2 < bytes.length ? B64_CHARS[b2 & 0x3f]! : '=';
  }
  return out;
}

export function base64ToBytes(b64: string): Uint8Array {
  const clean = b64.replace(/[\r\n\s]+/g, '').replace(/=+$/, '');
  const out = new Uint8Array(Math.floor((clean.length * 3) / 4));
  let pos = 0;
  for (let i = 0; i < clean.length; i += 4) {
    const c0 = B64_CHARS.indexOf(clean[i]!);
    const c1 = B64_CHARS.indexOf(clean[i + 1]!);
    const c2 = i + 2 < clean.length ? B64_CHARS.indexOf(clean[i + 2]!) : -1;
    const c3 = i + 3 < clean.length ? B64_CHARS.indexOf(clean[i + 3]!) : -1;
    if (c0 < 0 || c1 < 0) throw new Error('Invalid base64 string.');
    out[pos++] = (c0 << 2) | (c1 >> 4);
    if (c2 >= 0) out[pos++] = ((c1 & 0x0f) << 4) | (c2 >> 2);
    if (c3 >= 0) out[pos++] = ((c2 & 0x03) << 6) | c3;
  }
  return out.subarray(0, pos);
}

export function isEncryptedEnvelope(raw: string): boolean {
  if (!raw || raw[0] !== '{') return false;
  try {
    const parsed = JSON.parse(raw) as Partial<EncryptedEnvelopeV1>;
    return (
      parsed.v === 1 &&
      parsed.alg === 'AES-256-GCM' &&
      typeof parsed.iv === 'string' &&
      typeof parsed.ct === 'string'
    );
  } catch {
    return false;
  }
}

function encodeUtf8(str: string): Uint8Array {
  return new TextEncoder().encode(str);
}

function decodeUtf8(bytes: Uint8Array): string {
  return new TextDecoder().decode(bytes);
}

/**
 * Encrypts a UTF-8 plaintext string using AES-256-GCM with the supplied 32-byte key
 * and 12-byte CSPRNG nonce. Pure JS (compatible with Expo Go, Hermes, and Node).
 */
export function encryptStringAesGcm(plaintext: string, keyBytes: Uint8Array, ivBytes: Uint8Array): string {
  if (keyBytes.length !== KEY_LENGTH_BYTES) {
    throw new Error(`AES-256-GCM requires a ${KEY_LENGTH_BYTES}-byte key.`);
  }
  if (ivBytes.length !== IV_LENGTH_BYTES) {
    throw new Error(`AES-256-GCM requires a ${IV_LENGTH_BYTES}-byte IV.`);
  }
  const cipher = gcm(keyBytes, ivBytes);
  const ciphertext = cipher.encrypt(encodeUtf8(plaintext));
  const envelope: EncryptedEnvelopeV1 = {
    v: 1,
    alg: 'AES-256-GCM',
    iv: bytesToBase64(ivBytes),
    ct: bytesToBase64(ciphertext),
  };
  return JSON.stringify(envelope);
}

/**
 * Decrypts and authenticates a versioned AES-256-GCM envelope.
 * Throws if tampered, truncated, or decrypted with the wrong key.
 */
export function decryptStringAesGcm(rawEnvelope: string, keyBytes: Uint8Array): string {
  if (keyBytes.length !== KEY_LENGTH_BYTES) {
    throw new Error(`AES-256-GCM requires a ${KEY_LENGTH_BYTES}-byte key.`);
  }
  const parsed = JSON.parse(rawEnvelope) as Partial<EncryptedEnvelopeV1>;
  if (parsed.v !== 1 || parsed.alg !== 'AES-256-GCM' || typeof parsed.iv !== 'string' || typeof parsed.ct !== 'string') {
    throw new Error('Invalid encrypted cache envelope.');
  }
  const iv = base64ToBytes(parsed.iv);
  const ct = base64ToBytes(parsed.ct);
  if (iv.length !== IV_LENGTH_BYTES) {
    throw new Error('Invalid AES-256-GCM nonce length.');
  }
  const cipher = gcm(keyBytes, iv);
  const plaintext = cipher.decrypt(ct);
  return decodeUtf8(plaintext);
}

export function getEnvelopeConstants() {
  return { KEY_LENGTH_BYTES, IV_LENGTH_BYTES };
}
