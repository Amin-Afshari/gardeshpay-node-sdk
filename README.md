# GardeshPay Node SDK (`gardeshpay-sdk`)

Official **Node.js SDK** for the **GardeshPay Merchant API**.

It wraps the payment APIs merchants call from their backend: create → redirect buyer → verify before fulfill, with **API key + HMAC-SHA256** request signing (and webhook signature helpers).

```bash
npm install gardeshpay-sdk
```

> The unscoped npm name `gardeshpay` is already taken by an unrelated 2020 package (`1.0.2`). This official SDK publishes as **`gardeshpay-sdk`**. Import class name is still `GardeshPay`.

> **Server-side only.** Never put `apiKey` / `hmacSecret` in browser code.

---

## What this package does

| You call | SDK does |
|----------|----------|
| `createPayment(...)` | `POST /v1/payments` + HMAC headers + idempotency |
| `verifyPayment(id)` | `POST /v1/payments/{id}/verify` (fulfillment gate) |
| `getPayment(id)` | `GET /v1/payments/{id}` |
| `verifyWebhook(...)` | Check inbound webhook HMAC (notification only) |

Same HTTP API as cURL / OpenAPI — just less boilerplate.

---

## Quick start

```ts
import { GardeshPay } from "gardeshpay-sdk";

const gp = new GardeshPay({
  apiKey: process.env.GARDESHPAY_API_KEY!,
  hmacSecret: process.env.GARDESHPAY_HMAC_SECRET!,
  baseUrl: process.env.GARDESHPAY_BASE_URL!, // e.g. https://api.example.com/v1
});

// 1) Create payment
const payment = await gp.createPayment({
  orderRef: "ORD-1001",
  amountRial: 250_000,
  returnUrl: "https://shop.example.com/return",
  description: "Order 1001",
  customerMobile: "09121234567",
  customerFullName: "Mina Karimi",
});

// 2) Redirect the buyer
const redirectTo = payment.startPayUrl ?? payment.checkoutUrl;
// res.redirect(redirectTo)

// 3) On returnUrl — ALWAYS verify before fulfill
const verified = await gp.verifyPayment(payment.paymentId);
if (verified.status === "SUCCEEDED") {
  // ship / unlock order
}
```

---

## Auth (HMAC)

Every request is signed as:

```text
METHOD\nPATH?QUERY\nTIMESTAMP\nNONCE\nSHA256_HEX(body)
X-Signature = Base64(HMAC-SHA256(hmacSecret, canonical))
```

Headers sent automatically:

- `X-Api-Key`
- `X-Timestamp` (unix seconds)
- `X-Nonce`
- `X-Signature`
- `Idempotency-Key` on create / verify

Get keys from the merchant portal after your gateway is **ACTIVE** (API keys page).

---

## Webhooks (optional notifications)

Webhooks are **not** proof of payment. Always `verifyPayment` (or GET status) before fulfill.

```ts
import { verifyWebhook } from "gardeshpay-sdk";
import express from "express";

const app = express();
app.post(
  "/webhooks/gardeshpay",
  express.raw({ type: "application/json" }),
  (req, res) => {
    const result = verifyWebhook({
      secret: process.env.GARDESHPAY_WEBHOOK_SECRET!,
      rawBody: req.body as Buffer,
      headers: req.headers,
    });
    if (!result.ok) return res.status(401).send(result.reason);

    // enqueue background verifyPayment(paymentId) — then fulfill
    res.sendStatus(200);
  },
);
```

Configure the webhook URL + secret on the gateway settings page in the portal.

`verifyWebhook` validates the signed delivery headers for you. You still must verify the payment; delivery success ≠ money settled.

---

## API reference

### `new GardeshPay(options)`

| Option | Required | Description |
|--------|----------|-------------|
| `apiKey` | yes | Portal API key (`pk_…`) |
| `hmacSecret` | yes | HMAC secret for that key |
| `baseUrl` | yes | Base URL **including** `/v1` |
| `timeoutMs` | no | Default `30000` |
| `fetch` | no | Custom fetch (tests) |

### `createPayment(input)`

| Field | Required | Notes |
|-------|----------|-------|
| `orderRef` | yes | Your order id |
| `amountRial` | yes | Integer Rials |
| `returnUrl` | yes | Buyer browser return (not proof) |
| `callbackUrl` | no | Optional webhook override if allowed |
| `description` | no | max 256 |
| `expiresInSec` | no | 60–86400 |
| `gatewayId` | no | UUID when API key is not gateway-bound |
| `customerMobile` | no (recommended) | `09…` or `+98…` |
| `customerFullName` | no | max 128 |
| `idempotencyKey` | no | Auto UUID if omitted |

Returns `paymentId`, `authority`, `checkoutUrl`, `startPayUrl` (when present), `status`, …

### `verifyPayment(paymentId)`

Fulfill only when `status === "SUCCEEDED"`. Safe to retry (idempotent).

### `getPayment(paymentId)`

Read current payment status (not a substitute for `verifyPayment` before fulfill).

### Errors

Failed HTTP calls throw `GardeshPayError` with `status`, optional `code` / `correlationId`, and problem-details body when present.

---

## Payment flow

```text
Merchant backend                 GardeshPay API              Buyer
     |-- createPayment ---------->|                           |
     |<-- paymentId + URLs -------|                           |
     |--------- redirect buyer ------------------------------>|
     |                           |<-- pay at bank/checkout ---|
     |<-- returnUrl?paymentId ----|                           |
     |-- verifyPayment ---------->|                           |
     |<-- SUCCEEDED / … ----------|                           |
     |-- fulfill order -----------|                           |
```

Optional: webhook `payment.succeeded` may arrive in parallel — still verify.

---

## TypeScript

Published with full `.d.ts`. Works with ESM and CommonJS:

```ts
import { GardeshPay } from "gardeshpay-sdk";
// or
const { GardeshPay } = require("gardeshpay-sdk");
```

Node **18+** (native `fetch` + `node:crypto`).

---

## Development

```bash
npm install
npm test
npm run build
```

---

## Security checklist

- [ ] Store secrets in env / secret manager — never in git or frontend
- [ ] Use HTTPS `returnUrl` / webhook URL
- [ ] Treat `returnUrl` query as a hint only
- [ ] Treat webhook as a hint only
- [ ] Fulfill only after `verifyPayment` → `SUCCEEDED`
- [ ] Use unique `orderRef` / idempotency keys

---

## License

MIT © GardeshPay
