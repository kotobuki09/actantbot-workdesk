import { createHash, randomBytes } from "node:crypto"

/**
 * Request-scoped privacy tokenization for model traffic.
 *
 * This module is not an enforcement decision and does not make model output authoritative. It is
 * a data-minimisation boundary: the model receives typed placeholders, while the reversible
 * mapping remains inside the ActantOS process for the lifetime of one model request. Rehydration
 * is exact-token replacement on the response path; unknown or hallucinated placeholders are never
 * resolved.
 *
 * Pattern detection is intentionally only the first layer. High-recall person/address detection,
 * OCR, and multilingual PII detection should be added as local detectors through the
 * `SensitiveSpanDetector` interface rather than by sending unresolved sensitive text to a third
 * party for classification.
 */

export const SENSITIVE_ENTITY_TYPES = [
  "email_address",
  "phone_number",
  "credit_card_number",
  "national_id",
  "tax_identifier",
  "bank_account_number",
  "one_time_code",
  "aws_access_key_id",
  "bearer_token",
  "api_token",
  "jwt",
  "private_key",
  "secret_value",
  "custom_sensitive_value",
] as const

export type SensitiveEntityType = (typeof SENSITIVE_ENTITY_TYPES)[number]

export type SensitiveSpan = {
  readonly start: number
  readonly end: number
  readonly entityType: SensitiveEntityType
  readonly confidence: number
  readonly detector: string
}

export type SensitiveSpanDetector = (text: string) => readonly SensitiveSpan[]

export type PrivacyScope = {
  readonly tenantId: string
  readonly requestId: string
  readonly sessionId?: string | undefined
}

export type TokenizedText = {
  readonly text: string
  readonly spans: readonly SensitiveSpan[]
  readonly countsByType: Readonly<Partial<Record<SensitiveEntityType, number>>>
}

export type RehydratedText = {
  readonly text: string
  readonly restoredTokens: readonly string[]
  readonly unresolvedTokens: readonly string[]
}

export type TokenizedJsonValue = {
  readonly value: unknown
  readonly spans: readonly SensitiveSpan[]
  readonly countsByType: Readonly<Partial<Record<SensitiveEntityType, number>>>
}

const sha256Text = (value: string): string =>
  createHash("sha256").update(value, "utf8").digest("hex")

const EMAIL_PATTERN = /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi
const PHONE_PATTERN = /(?<!\w)(?:\+?\d[\d().\-\s]{7,17}\d)(?!\w)/g
const CREDIT_CARD_PATTERN = /\b(?:\d[ -]?){13,19}\b/g
const AWS_ACCESS_KEY_ID_PATTERN = /\b(?:AKIA|ASIA|ABIA|AIDA)[A-Z0-9]{16}\b/g
const GITHUB_TOKEN_PATTERN = /\bgh[pousr]_[A-Za-z0-9_]{20,}\b/g
const SLACK_TOKEN_PATTERN = /\bxox[baprs]-[A-Za-z0-9-]{10,}\b/g
const API_TOKEN_PATTERN = /\b(?:sk|pk)_(?:live|test)_[A-Za-z0-9]{16,}\b|\bsk-(?:proj-|ant-)?[A-Za-z0-9_-]{20,}\b/g
const JWT_PATTERN = /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/g
const PRIVATE_KEY_BLOCK_PATTERN =
  /-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z0-9 ]*PRIVATE KEY-----/g
const BEARER_TOKEN_PATTERN = /\bBearer\s+([A-Za-z0-9._~+/=-]{12,})\b/gi
const SECRET_ASSIGNMENT_PATTERN =
  /\b([A-Z0-9_]*(?:SECRET|TOKEN|PASSWORD|PASSWD|API_KEY|ACCESS_KEY|PRIVATE_KEY)[A-Z0-9_]*)=([^\s"']+)/g
const SENSITIVE_OBJECT_KEY =
  /pass|secret|token|api[_-]?key|private[_-]?key|authorization|credential|bearer/i

const TYPE_PRIORITY: Readonly<Record<SensitiveEntityType, number>> = {
  private_key: 100,
  jwt: 90,
  aws_access_key_id: 85,
  bearer_token: 84,
  api_token: 83,
  secret_value: 82,
  one_time_code: 80,
  national_id: 76,
  tax_identifier: 74,
  bank_account_number: 72,
  credit_card_number: 70,
  email_address: 60,
  phone_number: 50,
  custom_sensitive_value: 40,
}

const validLuhn = (digits: string): boolean => {
  let sum = 0
  let doubleDigit = false

  for (let index = digits.length - 1; index >= 0; index -= 1) {
    const digit = digits.charCodeAt(index) - 48
    if (digit < 0 || digit > 9) {
      return false
    }

    let value = digit
    if (doubleDigit) {
      value *= 2
      if (value > 9) {
        value -= 9
      }
    }

    sum += value
    doubleDigit = !doubleDigit
  }

  return sum % 10 === 0
}

const spansFromPattern = (
  text: string,
  pattern: RegExp,
  entityType: SensitiveEntityType,
  detector: string,
  confidence: number,
  valueGroup?: number,
): SensitiveSpan[] => {
  pattern.lastIndex = 0
  const spans: SensitiveSpan[] = []

  for (const match of text.matchAll(pattern)) {
    const matchIndex = match.index
    const fullMatch = match[0]
    const value = valueGroup === undefined ? fullMatch : match[valueGroup]

    if (value === undefined || value.length === 0) {
      continue
    }

    const valueOffset = valueGroup === undefined ? 0 : fullMatch.indexOf(value)
    if (valueOffset < 0) {
      continue
    }

    if (entityType === "credit_card_number") {
      const digits = value.replaceAll(/[^\d]/g, "")
      if (digits.length < 13 || digits.length > 19 || !validLuhn(digits)) {
        continue
      }
    }

    spans.push({
      start: matchIndex + valueOffset,
      end: matchIndex + valueOffset + value.length,
      entityType,
      confidence,
      detector,
    })
  }

  return spans
}

export const detectSensitiveSpans = (text: string): readonly SensitiveSpan[] => [
  ...spansFromPattern(text, PRIVATE_KEY_BLOCK_PATTERN, "private_key", "private-key-block", 0.99),
  ...spansFromPattern(text, JWT_PATTERN, "jwt", "jwt-shape", 0.98),
  ...spansFromPattern(text, AWS_ACCESS_KEY_ID_PATTERN, "aws_access_key_id", "aws-access-key-id", 0.98),
  ...spansFromPattern(text, GITHUB_TOKEN_PATTERN, "api_token", "github-token", 0.98),
  ...spansFromPattern(text, SLACK_TOKEN_PATTERN, "api_token", "slack-token", 0.98),
  ...spansFromPattern(text, API_TOKEN_PATTERN, "api_token", "api-token-shape", 0.95),
  ...spansFromPattern(text, BEARER_TOKEN_PATTERN, "bearer_token", "bearer-token", 0.95, 1),
  ...spansFromPattern(text, SECRET_ASSIGNMENT_PATTERN, "secret_value", "secret-assignment", 0.9, 2),
  ...spansFromPattern(text, CREDIT_CARD_PATTERN, "credit_card_number", "luhn-checksum", 0.96),
  ...spansFromPattern(text, EMAIL_PATTERN, "email_address", "email-pattern", 0.98),
  ...spansFromPattern(text, PHONE_PATTERN, "phone_number", "phone-pattern", 0.7),
]

const overlaps = (left: SensitiveSpan, right: SensitiveSpan): boolean =>
  left.start < right.end && right.start < left.end

export const selectNonOverlappingSpans = (
  spans: readonly SensitiveSpan[],
): readonly SensitiveSpan[] => {
  const ordered = [...spans].sort((left, right) => {
    const priority = TYPE_PRIORITY[right.entityType] - TYPE_PRIORITY[left.entityType]
    if (priority !== 0) return priority

    const length = right.end - right.start - (left.end - left.start)
    if (length !== 0) return length

    const confidence = right.confidence - left.confidence
    if (confidence !== 0) return confidence

    return left.start - right.start
  })

  const selected: SensitiveSpan[] = []
  for (const span of ordered) {
    if (span.start < 0 || span.end <= span.start) {
      continue
    }

    if (!selected.some((existing) => overlaps(existing, span))) {
      selected.push(span)
    }
  }

  return selected.sort((left, right) => left.start - right.start)
}

const incrementCount = (
  counts: Partial<Record<SensitiveEntityType, number>>,
  entityType: SensitiveEntityType,
): void => {
  counts[entityType] = (counts[entityType] ?? 0) + 1
}

const tokenPattern = /\[ACTANTOS_[A-Z0-9_]+_\d+_[a-f0-9]{8}\]/g

export class EphemeralPrivacyTokenVault {
  readonly #scope: PrivacyScope
  readonly #createdAtMs: number
  readonly #ttlMs: number
  readonly #now: () => Date
  readonly #values = new Map<string, string>()

  constructor(options: {
    readonly scope: PrivacyScope
    readonly ttlMs?: number | undefined
    readonly now?: (() => Date) | undefined
  }) {
    this.#scope = options.scope
    this.#createdAtMs = (options.now ?? (() => new Date()))().getTime()
    this.#ttlMs = options.ttlMs ?? 10 * 60 * 1000
    this.#now = options.now ?? (() => new Date())
  }

  get size(): number {
    return this.#values.size
  }

  get expired(): boolean {
    return this.#now().getTime() - this.#createdAtMs > this.#ttlMs
  }

  #assertLiveScope(scope: PrivacyScope): void {
    if (
      scope.tenantId !== this.#scope.tenantId ||
      scope.requestId !== this.#scope.requestId ||
      scope.sessionId !== this.#scope.sessionId
    ) {
      throw new Error("privacy token vault scope mismatch")
    }

    if (this.expired) {
      throw new Error("privacy token vault expired")
    }
  }

  store(token: string, value: string): void {
    if (this.expired) {
      throw new Error("privacy token vault expired")
    }

    this.#values.set(token, value)
  }

  tokenForValue(entityType: SensitiveEntityType, value: string): string | undefined {
    for (const [token, existingValue] of this.#values.entries()) {
      if (existingValue === value && token.includes(`_${entityType.toUpperCase()}_`)) {
        return token
      }
    }

    return undefined
  }

  rehydrate(text: string, scope: PrivacyScope): RehydratedText {
    this.#assertLiveScope(scope)

    let output = text
    const restoredTokens: string[] = []

    for (const [token, value] of this.#values.entries()) {
      if (output.includes(token)) {
        output = output.replaceAll(token, value)
        restoredTokens.push(token)
      }
    }

    tokenPattern.lastIndex = 0
    const unresolvedTokens = [...output.matchAll(tokenPattern)].map((match) => match[0])

    return {
      text: output,
      restoredTokens,
      unresolvedTokens: [...new Set(unresolvedTokens)],
    }
  }

  close(): void {
    this.#values.clear()
  }
}

export type PrivacyTokenizerOptions = {
  readonly scope: PrivacyScope
  readonly ttlMs?: number | undefined
  readonly now?: (() => Date) | undefined
  readonly detectors?: readonly SensitiveSpanDetector[] | undefined
  readonly includeDefaultDetectors?: boolean | undefined
}

/**
 * Shared tokenizer for all strings in one model request. Reusing the same vault keeps repeated
 * values stable across messages while keeping the mapping scoped away from every other request.
 */
export class PrivacyTokenizer {
  readonly #scope: PrivacyScope
  readonly #vault: EphemeralPrivacyTokenVault
  readonly #detectors: readonly SensitiveSpanDetector[]
  readonly #includeDefaultDetectors: boolean
  readonly #nonce = randomBytes(4).toString("hex")
  #nextTokenId = 1

  constructor(options: PrivacyTokenizerOptions) {
    this.#scope = options.scope
    this.#vault = new EphemeralPrivacyTokenVault({
      scope: options.scope,
      ttlMs: options.ttlMs,
      now: options.now,
    })
    this.#detectors = options.detectors ?? []
    this.#includeDefaultDetectors = options.includeDefaultDetectors ?? true
  }

  get vault(): EphemeralPrivacyTokenVault {
    return this.#vault
  }

  #tokenFor(entityType: SensitiveEntityType, value: string): string {
    const existing = this.#vault.tokenForValue(entityType, value)
    if (existing !== undefined) {
      return existing
    }

    const token = `[ACTANTOS_${entityType.toUpperCase()}_${this.#nextTokenId}_${this.#nonce}]`
    this.#nextTokenId += 1
    this.#vault.store(token, value)
    return token
  }

  tokenizeText(input: string): TokenizedText {
    const detected = this.#includeDefaultDetectors ? detectSensitiveSpans(input) : []
    const custom = this.#detectors.flatMap((detector) => detector(input))
    const spans = selectNonOverlappingSpans([...detected, ...custom]).filter(
      (span) => span.start >= 0 && span.end <= input.length,
    )

    let output = ""
    let cursor = 0
    const countsByType: Partial<Record<SensitiveEntityType, number>> = {}

    for (const span of spans) {
      const value = input.slice(span.start, span.end)
      output += input.slice(cursor, span.start)
      output += this.#tokenFor(span.entityType, value)
      incrementCount(countsByType, span.entityType)
      cursor = span.end
    }

    output += input.slice(cursor)

    return {
      text: output,
      spans,
      countsByType,
    }
  }

  tokenizeJsonValue(value: unknown): TokenizedJsonValue {
    const spans: SensitiveSpan[] = []
    const countsByType: Partial<Record<SensitiveEntityType, number>> = {}

    const walk = (candidate: unknown, key?: string): unknown => {
      if (typeof candidate === "string") {
        if (key !== undefined && SENSITIVE_OBJECT_KEY.test(key) && candidate.length > 0) {
          incrementCount(countsByType, "secret_value")
          return this.#tokenFor("secret_value", candidate)
        }

        const tokenized = this.tokenizeText(candidate)
        spans.push(...tokenized.spans)
        for (const [entityType, count] of Object.entries(tokenized.countsByType)) {
          const typedEntityType = entityType as SensitiveEntityType
          countsByType[typedEntityType] = (countsByType[typedEntityType] ?? 0) + count
        }
        return tokenized.text
      }

      if (Array.isArray(candidate)) {
        return candidate.map((item) => walk(item))
      }

      if (candidate !== null && typeof candidate === "object") {
        return Object.fromEntries(
          Object.entries(candidate).map(([nestedKey, nestedValue]) => [
            nestedKey,
            walk(nestedValue, nestedKey),
          ]),
        )
      }

      return candidate
    }

    return {
      value: walk(value),
      spans,
      countsByType,
    }
  }

  rehydrateText(text: string): RehydratedText {
    return this.#vault.rehydrate(text, this.#scope)
  }

  /**
   * Restore every string inside a JSON-shaped provider response. Keys are not rewritten: they are
   * schema and provider metadata, while reversible sensitive values only ever appear in values.
   */
  rehydrateJsonValue(value: unknown): {
    readonly value: unknown
    readonly restoredTokens: readonly string[]
    readonly unresolvedTokens: readonly string[]
  } {
    const restored = new Set<string>()
    const unresolved = new Set<string>()

    const walk = (candidate: unknown): unknown => {
      if (typeof candidate === "string") {
        const result = this.rehydrateText(candidate)
        for (const token of result.restoredTokens) restored.add(token)
        for (const token of result.unresolvedTokens) unresolved.add(token)
        return result.text
      }

      if (Array.isArray(candidate)) {
        return candidate.map((item) => walk(item))
      }

      if (candidate !== null && typeof candidate === "object") {
        return Object.fromEntries(
          Object.entries(candidate).map(([key, nestedValue]) => [key, walk(nestedValue)]),
        )
      }

      return candidate
    }

    return {
      value: walk(value),
      restoredTokens: [...restored],
      unresolvedTokens: [...unresolved],
    }
  }

  close(): void {
    this.#vault.close()
  }
}

export const sensitiveValueDigest = (value: string): string => `sha256:${sha256Text(value)}`
