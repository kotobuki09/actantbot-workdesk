import assert from "node:assert/strict"
import test from "node:test"

import { PrivacyTokenizer, type PrivacyScope } from "./privacy-gateway.ts"
import { invokeModelWithPrivacy, UnresolvedPrivacyTokenError } from "./privacy-model-gateway.ts"
import { createVietnameseSensitiveSpanDetector } from "./vietnamese-sensitive-data.ts"

const scope = {
  tenantId: "tenant-eval",
  requestId: "request-eval",
  sessionId: "session-eval",
}

const createTokenizer = (tokenizerScope: PrivacyScope) => new PrivacyTokenizer({
  scope: tokenizerScope,
  detectors: [createVietnameseSensitiveSpanDetector()],
})

type ChatRequest = {
  readonly model: string
  readonly messages: readonly { readonly role: string; readonly content: string }[]
  readonly metadata?: Record<string, unknown>
}

type ChatResponse = {
  readonly answer: string
}

const leakageCorpus = [
  {
    name: "vietnamese contact and identity",
    input: "Khách hàng có CCCD 079123456789, số điện thoại 0912 345 678 và email ada@example.com",
    canaries: ["079123456789", "0912 345 678", "ada@example.com"],
  },
  {
    name: "bank and otp",
    input: "Chuyển vào số tài khoản 1234567890123; mã xác thực là 482913",
    canaries: ["1234567890123", "482913"],
  },
  {
    name: "credential free text",
    input: `Dùng bearer abcdef1234567890 và key ${["sk-proj", "abcdefghijklmnopqrstuvwxyz"].join("-")}`,
    canaries: ["abcdef1234567890", "abcdefghijklmnopqrstuvwxyz"],
  },
] as const

const invokeCapture = async (request: ChatRequest, responseText = "done") => {
  const protectedPayloads: string[] = []
  const result = await invokeModelWithPrivacy<ChatRequest, ChatResponse>({
    scope,
    request,
    createTokenizer,
    transport: async (protectedRequest) => {
      protectedPayloads.push(JSON.stringify(protectedRequest))
      return { answer: responseText }
    },
  })
  return { result, protectedPayload: protectedPayloads[0] ?? "" }
}

test("privacy leakage eval: corpus canaries never reach the protected provider payload", async () => {
  for (const item of leakageCorpus) {
    const { protectedPayload } = await invokeCapture({
      model: "eval-model",
      messages: [{ role: "user", content: item.input }],
    })

    for (const canary of item.canaries) {
      assert.equal(protectedPayload.includes(canary), false, `${item.name} leaked ${canary}`)
    }
    assert.match(protectedPayload, /ACTANTOS_/, `${item.name} did not exercise tokenization`)
  }
})

test("privacy leakage eval: response path restores exact known placeholders", async () => {
  let providerToken = ""
  const result = await invokeModelWithPrivacy<ChatRequest, ChatResponse>({
    scope,
    request: {
      model: "eval-model",
      messages: [{ role: "user", content: "Liên hệ ada@example.com" }],
    },
    createTokenizer,
    transport: async (protectedRequest) => {
      providerToken = JSON.stringify(protectedRequest).match(/\[ACTANTOS_EMAIL_ADDRESS[^\]]+\]/)?.[0] ?? ""
      return { answer: `Tôi sẽ liên hệ ${providerToken}` }
    },
  })

  assert.notEqual(providerToken, "")
  assert.equal(result.response.answer, "Tôi sẽ liên hệ ada@example.com")
  assert.equal(result.restoredTokens.length, 1)
  assert.deepEqual(result.unresolvedTokens, [])
})

test("privacy leakage eval: repeated sensitive values use one stable placeholder in provider payload", async () => {
  const { protectedPayload } = await invokeCapture({
    model: "eval-model",
    messages: [
      { role: "user", content: "Email ada@example.com" },
      { role: "user", content: "Nhắc lại: ada@example.com" },
    ],
  })
  const tokens = protectedPayload.match(/\[ACTANTOS_EMAIL_ADDRESS_\d+_[a-f0-9]{8}\]/g) ?? []

  assert.equal(tokens.length, 2)
  assert.equal(tokens[0], tokens[1])
  assert.equal(protectedPayload.includes("ada@example.com"), false)
})

test("privacy leakage eval: credential-like metadata is protected even without standard token shape", async () => {
  const { protectedPayload } = await invokeCapture({
    model: "eval-model",
    messages: [{ role: "user", content: "hello" }],
    metadata: { vendorApiCredential: "tenant-local-credential-material" },
  })

  assert.equal(protectedPayload.includes("tenant-local-credential-material"), false)
  assert.match(protectedPayload, /ACTANTOS_SECRET_VALUE/)
})

test("privacy leakage eval: hallucinated Vietnamese response placeholders fail closed", async () => {
  await assert.rejects(
    invokeModelWithPrivacy<ChatRequest, ChatResponse>({
      scope,
      request: {
        model: "eval-model",
        messages: [{ role: "user", content: "CCCD 079123456789" }],
      },
      createTokenizer,
      transport: async () => ({
        answer: "dùng [ACTANTOS_NATIONAL_ID_99_deadbeef]",
      }),
    }),
    (error: unknown) => error instanceof UnresolvedPrivacyTokenError,
  )
})
