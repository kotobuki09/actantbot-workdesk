import assert from "node:assert/strict"
import test from "node:test"

import {
  EphemeralPrivacyTokenVault,
  PrivacyTokenizer,
  detectSensitiveSpans,
  sensitiveValueDigest,
  type SensitiveSpan,
} from "./privacy-gateway.ts"

const scope = {
  tenantId: "tenant-demo",
  requestId: "request-1",
  sessionId: "session-1",
}

const tokenizerFor = (input?: Partial<ConstructorParameters<typeof PrivacyTokenizer>[0]>) =>
  new PrivacyTokenizer({ scope, ...input })

test("privacy gateway: secrets and personal identifiers are replaced before model egress", () => {
  const tokenizer = tokenizerFor()
  const awsAccessKey = ["AKIA", "IOSFODNN7EXAMPLE"].join("")
  const input = [
    "Email me at ada@example.com or call +84 912 345 678.",
    "Use Authorization: Bearer abcdef1234567890",
    "OpenAI key sk-proj-abcdefghijklmnopqrstuvwxyz",
    `AWS key ${awsAccessKey}`,
  ].join("\n")

  const result = tokenizer.tokenizeText(input)

  assert.notEqual(result.text, input)
  assert.doesNotMatch(result.text, /ada@example\.com/)
  assert.doesNotMatch(result.text, /912 345 678/)
  assert.doesNotMatch(result.text, /abcdef1234567890/)
  assert.doesNotMatch(result.text, /sk-proj-abcdefghijklmnopqrstuvwxyz/)
  assert.equal(result.text.includes(awsAccessKey), false)
  assert.match(result.text, /\[ACTANTOS_EMAIL_ADDRESS_\d+_[a-f0-9]{8}\]/)
  assert.equal(result.countsByType.email_address, 1)
  assert.equal(result.countsByType.bearer_token, 1)
  assert.equal(result.countsByType.aws_access_key_id, 1)
})

test("privacy gateway: exact placeholders rehydrate on the response path", () => {
  const tokenizer = tokenizerFor()
  const tokenized = tokenizer.tokenizeText("Contact ada@example.com")
  const modelResponse = `I will contact ${tokenized.text.match(/\[ACTANTOS_[^\]]+\]/)?.[0] ?? "missing"} tomorrow.`

  const rehydrated = tokenizer.rehydrateText(modelResponse)

  assert.match(rehydrated.text, /ada@example\.com/)
  assert.doesNotMatch(rehydrated.text, /ACTANTOS_EMAIL_ADDRESS/)
  assert.equal(rehydrated.restoredTokens.length, 1)
  assert.deepEqual(rehydrated.unresolvedTokens, [])
})

test("privacy gateway: repeated sensitive values reuse one placeholder for model coherence", () => {
  const tokenizer = tokenizerFor()
  const first = tokenizer.tokenizeText("ada@example.com")
  const second = tokenizer.tokenizeText("again: ada@example.com")

  const firstToken = first.text.match(/\[ACTANTOS_[^\]]+\]/)?.[0]
  const secondToken = second.text.match(/\[ACTANTOS_[^\]]+\]/)?.[0]

  assert.equal(firstToken !== undefined, true)
  assert.equal(firstToken, secondToken)
  assert.equal(tokenizer.vault.size, 1)
})

test("privacy gateway: hallucinated or foreign placeholders are reported and never resolved", () => {
  const tokenizer = tokenizerFor()
  tokenizer.tokenizeText("ada@example.com")
  const foreign = "[ACTANTOS_EMAIL_ADDRESS_99_deadbeef]"

  const rehydrated = tokenizer.rehydrateText(`release ${foreign}`)

  assert.match(rehydrated.text, /ACTANTOS_EMAIL_ADDRESS_99_deadbeef/)
  assert.deepEqual(rehydrated.unresolvedTokens, [foreign])
})

test("privacy gateway: vault refuses another tenant, request, or session scope", () => {
  const vault = new EphemeralPrivacyTokenVault({ scope })
  vault.store("[ACTANTOS_EMAIL_ADDRESS_1_abcd1234]", "ada@example.com")

  assert.throws(
    () => vault.rehydrate("x", { ...scope, tenantId: "tenant-other" }),
    /scope mismatch/,
  )
  assert.throws(
    () => vault.rehydrate("x", { ...scope, requestId: "request-other" }),
    /scope mismatch/,
  )
  assert.throws(
    () => vault.rehydrate("x", { ...scope, sessionId: "session-other" }),
    /scope mismatch/,
  )
})

test("privacy gateway: vault expiry makes reversal fail closed", () => {
  let nowMs = Date.parse("2026-12-01T00:00:00.000Z")
  const now = () => new Date(nowMs)
  const tokenizer = tokenizerFor({ now, ttlMs: 1000 })
  tokenizer.tokenizeText("ada@example.com")

  nowMs += 2000

  assert.throws(() => tokenizer.rehydrateText("anything"), /expired/)
})

test("privacy gateway: object values under credential-like keys are tokenized even without a known shape", () => {
  const tokenizer = tokenizerFor()
  const result = tokenizer.tokenizeJsonValue({
    model: "test-model",
    messages: [
      {
        role: "user",
        content: "hello ada@example.com",
      },
    ],
    metadata: {
      vendorApiCredential: "not-a-standard-token-shape",
    },
  })

  const value = result.value as {
    messages: [{ content: string }]
    metadata: { vendorApiCredential: string }
  }

  assert.doesNotMatch(value.messages[0].content, /ada@example\.com/)
  assert.match(value.metadata.vendorApiCredential, /^\[ACTANTOS_SECRET_VALUE_/)
  assert.equal(result.countsByType.secret_value, 1)
})

test("privacy gateway: private keys are removed as a full block", () => {
  const tokenizer = tokenizerFor()
  const privateKey = [
    "-----BEGIN PRIVATE KEY-----",
    "abc123",
    "-----END PRIVATE KEY-----",
  ].join("\n")

  const result = tokenizer.tokenizeText(`before\n${privateKey}\nafter`)

  assert.doesNotMatch(result.text, /BEGIN PRIVATE KEY/)
  assert.doesNotMatch(result.text, /abc123/)
  assert.match(result.text, /\[ACTANTOS_PRIVATE_KEY_\d+_[a-f0-9]{8}\]/)
})

test("privacy gateway: credit card detection requires the Luhn checksum", () => {
  const valid = detectSensitiveSpans("card 4111 1111 1111 1111")
  const invalid = detectSensitiveSpans("card 4111 1111 1111 1112")

  assert.equal(valid.some((span) => span.entityType === "credit_card_number"), true)
  assert.equal(invalid.some((span) => span.entityType === "credit_card_number"), false)
})

test("privacy gateway: custom local detectors can cover tenant-specific identifiers", () => {
  const customerIdDetector = (text: string): readonly SensitiveSpan[] => {
    const span = text.indexOf("CUST-7788")
    return span === -1
      ? []
      : [
          {
            start: span,
            end: span + "CUST-7788".length,
            entityType: "custom_sensitive_value",
            confidence: 1,
            detector: "tenant-customer-id",
          },
        ]
  }
  const tokenizer = tokenizerFor({ detectors: [customerIdDetector] })

  const result = tokenizer.tokenizeText("customer CUST-7788 needs help")

  assert.doesNotMatch(result.text, /CUST-7788/)
  assert.equal(result.countsByType.custom_sensitive_value, 1)
})

test("privacy gateway: digest exposes integrity evidence without exposing the value", () => {
  const digest = sensitiveValueDigest("ada@example.com")

  assert.match(digest, /^sha256:[a-f0-9]{64}$/)
  assert.doesNotMatch(digest, /ada@example\.com/)
})
