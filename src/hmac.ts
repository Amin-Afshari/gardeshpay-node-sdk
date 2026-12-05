import { createHash, createHmac, randomUUID, timingSafeEqual } from "node:crypto";

/** SHA-256 hex of UTF-8 body (empty string when body is empty). */
export function sha256Hex(body: string | Buffer | Uint8Array): string {
  return createHash("sha256").update(body ?? "").digest("hex");
}

/**
 * Merchant API canonical string (must match Java `HmacSigner.merchantCanonical`):
 * `METHOD\nPATH?QUERY\nTIMESTAMP\nNONCE\nSHA256_HEX(body)`
 */
export function merchantCanonical(
  method: string,
  pathWithQuery: string,
  timestamp: string,
  nonce: string,
  bodySha256Hex: string,
): string {
  return [method, pathWithQuery, timestamp, nonce, bodySha256Hex].join("\n");
}

/** Base64(HMAC-SHA256(secret, canonical)) — value for `X-Signature`. */
export function hmacSha256Base64(secret: string, canonical: string): string {
  return createHmac("sha256", secret).update(canonical, "utf8").digest("base64");
}

/** Hex(HMAC-SHA256(secret, message)) — used for live webhook signatures. */
export function hmacSha256Hex(secret: string, message: string): string {
  return createHmac("sha256", secret).update(message, "utf8").digest("hex");
}

export function signMerchantRequest(opts: {
  secret: string;
  method: string;
  pathWithQuery: string;
  timestamp: string;
  nonce: string;
  body: string;
}): string {
  const bodyHash = sha256Hex(opts.body);
  const canonical = merchantCanonical(
    opts.method.toUpperCase(),
    opts.pathWithQuery,
    opts.timestamp,
    opts.nonce,
    bodyHash,
  );
  return hmacSha256Base64(opts.secret, canonical);
}

export function newNonce(): string {
  return `n-${randomUUID()}`;
}

export function newIdempotencyKey(): string {
  return randomUUID();
}

export function unixSeconds(now = Date.now()): string {
  return String(Math.floor(now / 1000));
}

export function safeEqualHex(a: string, b: string): boolean {
  try {
    const left = Buffer.from(a, "utf8");
    const right = Buffer.from(b, "utf8");
    if (left.length !== right.length) return false;
    return timingSafeEqual(left, right);
  } catch {
    return false;
  }
}
