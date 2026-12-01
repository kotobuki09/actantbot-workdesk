import assert from "node:assert/strict"
import test from "node:test"

import {
  invokeModelWithPrivacy,
  UnresolvedPrivacyTokenError,
} from "./privacy-model-gateway.ts"
import { PrivacyTokenizer, type SensitiveSpan } from "./privacy-gateway.ts"

const scope = {
  tenantId: "tenant-demo",
  requestId: "model-request-1",
  sessionId: "session-1",
}

type ChatRequest = {
  readonly model: string
  readonly messages: readonly { readonly role: string; readonly content: string }[]
}

type ChatResponse = {
  readonly choices: readonly {
    readonly message: { readonly role: string; readonly content: string }
  }[]
}

const firstPrivacyToken = (value: unknown): string => {
  const token = JSON.stringify(value).match(/\[ACTANTOS_[A-Z0-9_]+_\d+_[a-f0-9]{8}\]/)?.[0]
  if (token === undefined) {
    throw new Error("expected a privacy token in the protected payload")
  }
  return token
}

test("privacy model gateway: provider transport receives placeholders, caller receives restored text", async () => {
  const protectedPayloads: string[] = []
  const request: ChatRequest = {
    model: "test-model",
    messages: [
      {
        role: "user",
        content: "Please reply to ada@example.com and do not use key sk-proj-abcdefghijklmnopqrstuvwxyz",
      },
    ],
  }

  const result = await invokeModelWithPrivacy<ChatRequest, ChatResponse>({
    scope,
    request,
    transport: async (protectedRequest) => {
      protectedPayloads.push(JSON.stringify(protectedRequest))
      const token = firstPrivacyToken(protectedRequest)

      return {
        choices: [
          {
            message: {
              role: "assistant",
              content: `I will reply to ${token}.`,
            },
          },
        ],
      }
    },
  })

  const protectedPayload = protectedPayloads[0] ?? ""

  assert.doesNotMatch(protectedPayload, /ada@example\.com/)
  assert.doesNotMatch(protectedPayload, /sk-proj-abcdefghijklmnopqrstuvwxyz/)
  assert.match(protectedPayload, /ACTANTOS_EMAIL_ADDRESS/)
  assert.equal(result.response.choices[0]?.message.content.includes("ada@example.com"), true)
  assert.equal(result.countsByType.email_address, 1)
  assert.equal(result.restoredTokens.length, 1)
  assert.deepEqual(result.unresolvedTokens, [])
})

test("privacy model gateway: hallucinated response placeholders fail closed", async () => {
  await assert.rejects(
    invokeModelWithPrivacy<ChatRequest, ChatResponse>({
      scope,
      request: {
        model: "test-model",
        messages: [{ role: "user", content: "hello ada@example.com" }],
      },
      transport: async () => ({
        choices: [
          {
            message: {
              role: "assistant",
              content: "use [ACTANTOS_EMAIL_ADDRESS_99_deadbeef]",
            },
          },
        ],
      }),
    }),
    (error: unknown) => {
      assert.equal(error instanceof UnresolvedPrivacyTokenError, true)
      assert.deepEqual((error as UnresolvedPrivacyTokenError).unresolvedTokens, [
        "[ACTANTOS_EMAIL_ADDRESS_99_deadbeef]",
      ])
      return true
    },
  )
})

test("privacy model gateway: credential-like object keys are protected before transport", async () => {
  let protectedPayload = ""

  await invokeModelWithPrivacy({
    scope,
    request: {
      model: "test-model",
      vendorApiCredential: "credential-without-a-standard-shape",
      messages: [{ role: "user", content: "hello" }],
    },
    transport: async (protectedRequest) => {
      protectedPayload = JSON.stringify(protectedRequest)
      return { choices: [] }
    },
  })

  assert.doesNotMatch(protectedPayload, /credential-without-a-standard-shape/)
  assert.match(protectedPayload, /ACTANTOS_SECRET_VALUE/)
})

test("privacy model gateway: custom detector factory covers tenant-specific identifiers", async () => {
  const customerIdDetector = (text: string): readonly SensitiveSpan[] => {
    const start = text.indexOf("CUST-7788")
    return start === -1
      ? []
      : [
          {
            start,
            end: start + "CUST-7788".length,
            entityType: "custom_sensitive_value",
            confidence: 1,
            detector: "tenant-customer-id",
          },
        ]
  }
  let protectedPayload = ""

  await invokeModelWithPrivacy({
    scope,
    request: {
      model: "test-model",
      messages: [{ role: "user", content: "customer CUST-7788 needs help" }],
    },
    createTokenizer: (tokenizerScope) =>
      new PrivacyTokenizer({ scope: tokenizerScope, detectors: [customerIdDetector] }),
    transport: async (protectedRequest) => {
      protectedPayload = JSON.stringify(protectedRequest)
      return { choices: [] }
    },
  })

  assert.doesNotMatch(protectedPayload, /CUST-7788/)
  assert.match(protectedPayload, /ACTANTOS_CUSTOM_SENSITIVE_VALUE/)
})

test("privacy model gateway: token mappings are cleared after one invocation", async () => {
  let tokenizerFromFactory: PrivacyTokenizer | undefined

  await invokeModelWithPrivacy({
    scope,
    request: {
      model: "test-model",
      messages: [{ role: "user", content: "hello ada@example.com" }],
    },
    createTokenizer: (tokenizerScope) => {
      tokenizerFromFactory = new PrivacyTokenizer({ scope: tokenizerScope })
      return tokenizerFromFactory
    },
    transport: async () => ({ choices: [] }),
  })

  assert.equal(tokenizerFromFactory?.vault.size, 0)
})
