# Privacy gateway reference implementation

This repository now carries a public, self-contained reference implementation for the privacy boundary that a WorkDesk model adapter should apply before text leaves the operator-controlled environment.

The implementation lives in [`reference/privacy-gateway`](../reference/privacy-gateway). It is not the production WorkDesk server source and is not wired into the current portal release. It is a copyable integration module and executable contract for the server implementation.

## Security properties

The reference implementation is designed around one outermost model invocation:

1. Build the exact provider request object inside the WorkDesk server.
2. Tokenize every string in that request before the provider transport runs.
3. Send only the protected request to the model provider.
4. Restore only exact request-scoped placeholders in the provider response.
5. Fail closed when the response contains unknown or hallucinated placeholders.
6. Clear the reversible mapping when the invocation ends.

The token vault is ephemeral, memory-only, scoped by tenant/request/session, and time-limited. It does not become a policy decision, approval decision, or audit decision. ActantOS policy enforcement remains deterministic and separate.

## What is protected

The default local detectors cover common high-confidence sensitive shapes:

- email addresses and phone-like numbers;
- payment card numbers that pass the Luhn checksum;
- cloud access-key identifiers and common API token formats;
- JWT-shaped strings and bearer tokens;
- private-key blocks;
- secret-looking environment assignments;
- values stored under credential-like object keys;
- tenant-specific patterns supplied through `SensitiveSpanDetector`.

Detection is not a guarantee that all sensitive information has been found. Multilingual names, addresses, free-form confidential business data, OCR content, images, and low-context identifiers need additional local detectors, product-level data classification, or human approval boundaries.

The reference also includes `createVietnameseSensitiveSpanDetector` in `src/vietnamese-sensitive-data.ts`. It covers Vietnamese mobile number formats plus context-qualified national identity numbers, tax codes, bank account numbers, and one-time codes. Bare numeric strings are intentionally not classified as bank/tax/OTP data without nearby Vietnamese or English context. The detector does not claim reliable Vietnamese name or address recognition.

`src/privacy-leakage-eval.test.ts` is a seed leakage corpus. It checks that synthetic canaries do not reach the protected provider payload, repeated values remain coherent, exact known placeholders rehydrate, credential-shaped metadata is protected, and hallucinated typed placeholders fail closed. It is executable evidence for the integration contract, not yet a statistically meaningful precision/recall benchmark.

## TypeScript integration contract

A server-side adapter should use `invokeModelWithPrivacy` around the outermost non-streaming provider call:

```ts
import { invokeModelWithPrivacy } from "./reference/privacy-gateway/src/privacy-model-gateway.ts"

const result = await invokeModelWithPrivacy({
  scope: {
    tenantId: tenant.id,
    requestId: request.id,
    sessionId: session.id,
  },
  request: {
    model: selectedModel,
    messages: conversationMessages,
    systemInstruction: groundedInstruction,
  },
  transport: async (protectedRequest) => {
    // protectedRequest is the only object that may cross the provider boundary.
    return providerClient.generateContent(protectedRequest)
  },
})

// result.response has exact known placeholders restored before it reaches the user.
```

The integration must not send the original request object to a provider after constructing the protected request. If the provider SDK mutates request objects, pass a deep copy into the transport.

## Streaming boundary

The reference contract intentionally covers one non-streaming model call. Do not release streamed deltas directly to users if placeholders may be split across chunks. A streaming adapter must buffer or scan deltas until complete placeholders can be restored exactly, and must keep the same fail-closed behavior for unknown placeholders.

## Memory and logging

- Keep vault mappings in process memory only; do not persist them in PostgreSQL, logs, traces, analytics, or model-provider telemetry.
- Record counts by entity type and digest-based integrity evidence when observability is needed, not raw sensitive values.
- Treat credential-shaped object values as sensitive even when they do not match a known provider format.
- Use separate scope identifiers for tenant, request, and session. Never reuse a vault across users or requests.

## Adding tenant-specific detectors

Use a local `SensitiveSpanDetector` for deterministic tenant patterns. Detectors must run before model egress and must not call an external classifier with the sensitive text.

```ts
import type { SensitiveSpan } from "./reference/privacy-gateway/src/privacy-gateway.ts"

const customerIdDetector = (text: string): readonly SensitiveSpan[] => {
  const start = text.indexOf("CUST-0000")
  if (start === -1) return []

  return [{
    start,
    end: start + "CUST-0000".length,
    entityType: "custom_sensitive_value",
    confidence: 1,
    detector: "example-customer-id",
  }]
}
```

Production detectors should use precise validated patterns rather than fixed customer identifiers. The example above uses a synthetic value only.

## Local validation

```bash
cd reference/privacy-gateway
npm ci
npm run check
```

The check runs TypeScript typechecking and 27 unit tests covering tokenization, exact rehydration, repeated values, scope refusal, expiry, credential-shaped object keys, private-key blocks, checksum validation, custom detectors, Vietnamese numeric identifiers, leakage-corpus canaries, hallucinated placeholders, and vault cleanup.

## Deployment boundary

When an external or self-hosted model adapter is enabled, it should run inside the same private-network trust boundary as the WorkDesk server unless the organization has explicitly approved a provider egress path. Even for a self-hosted model, use the same gateway so provider logs and model-memory subsystems do not receive raw sensitive values by default.

This reference implementation does not replace access control, Cedar policy evaluation, approval receipts, network egress control, data retention review, or a product-specific DPIA/threat model.
