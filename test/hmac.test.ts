import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import {
  hmacSha256Base64,
  hmacSha256Hex,
  merchantCanonical,
  sha256Hex,
  signMerchantRequest,
} from "../src/hmac.ts";
import { verifyWebhook } from "../src/webhooks.ts";

const here = dirname(fileURLToPath(import.meta.url));
const fixturePath = join(
  here,
  "..",
  "..",
  "..",
  "platform-contracts",
  "fixtures",
  "merchant-api-hmac.json",
);

test("matches platform-contracts merchant-api-hmac fixture", () => {
  const fixture = JSON.parse(readFileSync(fixturePath, "utf8")) as {
    method: string;
    pathWithQuery: string;
    timestamp: string;
    nonce: string;
    body: string;
    bodySha256Hex: string;
    secret: string;
  };

  assert.equal(sha256Hex(fixture.body), fixture.bodySha256Hex);

  const canonical = merchantCanonical(
    fixture.method,
    fixture.pathWithQuery,
    fixture.timestamp,
    fixture.nonce,
    fixture.bodySha256Hex,
  );
  const signature = hmacSha256Base64(fixture.secret, canonical);
  assert.equal(
    signMerchantRequest({
      secret: fixture.secret,
      method: fixture.method,
      pathWithQuery: fixture.pathWithQuery,
      timestamp: fixture.timestamp,
      nonce: fixture.nonce,
      body: fixture.body,
    }),
    signature,
  );
  assert.match(signature, /^[A-Za-z0-9+/=]+$/);
});

test("verifyWebhook accepts live X-PayGate-Signature", () => {
  const secret = "test-secret-16chars";
  const rawBody = '{"paymentId":"p1","status":"SUCCEEDED"}';
  const t = "1698052800";
  const sig = hmacSha256Hex(secret, `${t}.${rawBody}`);
  const result = verifyWebhook({
    secret,
    rawBody,
    headers: {
      "X-PayGate-Signature": `sha256=${sig}`,
      "X-PayGate-Timestamp": t,
      "X-PayGate-Event": "payment.succeeded",
    },
    nowSeconds: 1698052800,
  });
  assert.equal(result.ok, true);
  if (result.ok) assert.equal(result.eventType, "payment.succeeded");
});

test("verifyWebhook rejects bad signature", () => {
  const result = verifyWebhook({
    secret: "test-secret-16chars",
    rawBody: "{}",
    headers: {
      "X-PayGate-Signature": "sha256=deadbeef",
      "X-PayGate-Timestamp": "1698052800",
    },
    nowSeconds: 1698052800,
  });
  assert.equal(result.ok, false);
});
