import { createHash, createHmac } from 'node:crypto';

function sha256Hex(value: string): string {
  return createHash('sha256').update(value, 'utf8').digest('hex');
}

function hmacSha256(key: Buffer | string, value: string): Buffer {
  return createHmac('sha256', key).update(value, 'utf8').digest();
}

function isPlaceholder(value: string | undefined): boolean {
  const trimmed = value?.trim() ?? '';
  if (!trimmed) return true;
  return trimmed.startsWith('replace-') || trimmed.startsWith('MY_AWS_');
}

export interface BedrockCredentials {
  accessKeyId: string;
  secretAccessKey: string;
  region: string;
}

export function resolveBedrockCredentials(
  env: Record<string, string | undefined> = process.env,
): BedrockCredentials | null {
  const accessKeyId = env.AWS_ACCESS_KEY_ID?.trim() ?? '';
  const secretAccessKey = env.AWS_SECRET_ACCESS_KEY?.trim() ?? '';
  const region = env.AWS_REGION?.trim() ?? '';
  if (isPlaceholder(accessKeyId) || isPlaceholder(secretAccessKey) || isPlaceholder(region)) {
    return null;
  }
  return { accessKeyId, secretAccessKey, region };
}

/**
 * Pure-Node AWS Signature Version 4 signer for Amazon Bedrock Converse REST API.
 * Zero external SDK dependencies; never logs or returns raw secret keys.
 */
export function signAwsBedrockRequest(params: {
  url: string;
  method: 'POST';
  body: string;
  credentials: BedrockCredentials;
  now?: Date;
}): Record<string, string> {
  const parsed = new URL(params.url);
  const now = params.now ?? new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, '');
  const dateStamp = amzDate.slice(0, 8);
  const service = 'bedrock';
  const region = params.credentials.region;
  const payloadHash = sha256Hex(params.body);

  const canonicalHeaders =
    `content-type:application/json\n` +
    `host:${parsed.host}\n` +
    `x-amz-content-sha256:${payloadHash}\n` +
    `x-amz-date:${amzDate}\n`;
  const signedHeaders = 'content-type;host;x-amz-content-sha256;x-amz-date';

  const canonicalRequest = [
    params.method,
    parsed.pathname,
    parsed.search ? parsed.search.slice(1) : '',
    canonicalHeaders,
    signedHeaders,
    payloadHash,
  ].join('\n');

  const credentialScope = `${dateStamp}/${region}/${service}/aws4_request`;
  const stringToSign = [
    'AWS4-HMAC-SHA256',
    amzDate,
    credentialScope,
    sha256Hex(canonicalRequest),
  ].join('\n');

  const kDate = hmacSha256(`AWS4${params.credentials.secretAccessKey}`, dateStamp);
  const kRegion = hmacSha256(kDate, region);
  const kService = hmacSha256(kRegion, service);
  const kSigning = hmacSha256(kService, 'aws4_request');
  const signature = createHmac('sha256', kSigning).update(stringToSign, 'utf8').digest('hex');

  return {
    'Content-Type': 'application/json',
    'X-Amz-Date': amzDate,
    'X-Amz-Content-Sha256': payloadHash,
    Authorization:
      `AWS4-HMAC-SHA256 Credential=${params.credentials.accessKeyId}/${credentialScope}, ` +
      `SignedHeaders=${signedHeaders}, Signature=${signature}`,
  };
}
