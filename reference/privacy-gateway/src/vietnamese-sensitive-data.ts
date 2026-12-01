import type { SensitiveEntityType, SensitiveSpan, SensitiveSpanDetector } from "./privacy-gateway.ts"

/**
 * Locale-specific deterministic detectors for Vietnamese operator contexts.
 *
 * These detectors intentionally use context words for identifiers whose number shapes are otherwise
 * ambiguous. They do not attempt unsupported claims such as reliable Vietnamese name/address detection.
 */

const VIETNAM_MOBILE_PATTERN = /(?<!\w)(?:\+84|84|0)(?:3|5|7|8|9)(?:[\s.-]?\d){8}(?!\w)/g
const NATIONAL_ID_PATTERN = /\b\d{9}(?:\d{3})?\b/g
const TAX_CODE_PATTERN = /\b\d{10}(?:-\d{3})?\b/g
const BANK_ACCOUNT_PATTERN = /\b\d{8,19}\b/g
const OTP_PATTERN = /\b\d{4,8}\b/g

const NATIONAL_ID_CONTEXT = [
  "cccd",
  "cmnd",
  "căn cước",
  "can cuoc",
  "chứng minh nhân dân",
  "chung minh nhan dan",
  "định danh",
  "dinh danh",
]
const TAX_CONTEXT = ["mã số thuế", "ma so thue", "tax code", "tax id", "mst"]
const BANK_CONTEXT = [
  "số tài khoản",
  "so tai khoan",
  "stk",
  "tài khoản ngân hàng",
  "tai khoan ngan hang",
  "bank account",
]
const OTP_CONTEXT = [
  "otp",
  "mã xác thực",
  "ma xac thuc",
  "mã xác nhận",
  "ma xac nhan",
  "verification code",
  "security code",
]

const digitsOnly = (value: string): string => value.replaceAll(/\D/g, "")

const contextMatches = (
  text: string,
  start: number,
  end: number,
  keywords: readonly string[],
): boolean => {
  const before = text.slice(Math.max(0, start - 72), start).toLowerCase()
  const after = text.slice(end, Math.min(text.length, end + 32)).toLowerCase()
  return keywords.some((keyword) => before.includes(keyword) || after.includes(keyword))
}

const spansFromPattern = (
  text: string,
  pattern: RegExp,
  entityType: SensitiveEntityType,
  detector: string,
  confidence: number,
  options: {
    readonly contextKeywords?: readonly string[] | undefined
    readonly validDigits?: ((digits: string) => boolean) | undefined
  } = {},
): SensitiveSpan[] => {
  pattern.lastIndex = 0
  const spans: SensitiveSpan[] = []

  for (const match of text.matchAll(pattern)) {
    const value = match[0]
    const start = match.index
    const end = start + value.length

    if (
      options.contextKeywords !== undefined &&
      !contextMatches(text, start, end, options.contextKeywords)
    ) {
      continue
    }

    if (options.validDigits !== undefined && !options.validDigits(digitsOnly(value))) {
      continue
    }

    spans.push({ start, end, entityType, confidence, detector })
  }

  return spans
}

const validVietnamMobileDigits = (digits: string): boolean =>
  (digits.startsWith("84") && digits.length === 11) ||
  (digits.startsWith("0") && digits.length === 10)

/** Create one detector covering high-confidence Vietnamese sensitive numeric shapes. */
export const createVietnameseSensitiveSpanDetector = (): SensitiveSpanDetector => {
  return (text: string): readonly SensitiveSpan[] => [
    ...spansFromPattern(
      text,
      VIETNAM_MOBILE_PATTERN,
      "phone_number",
      "vietnam-mobile-number",
      0.97,
      { validDigits: validVietnamMobileDigits },
    ),
    ...spansFromPattern(
      text,
      NATIONAL_ID_PATTERN,
      "national_id",
      "vietnam-national-id-context",
      0.93,
      {
        contextKeywords: NATIONAL_ID_CONTEXT,
        validDigits: (digits) => digits.length === 9 || digits.length === 12,
      },
    ),
    ...spansFromPattern(
      text,
      TAX_CODE_PATTERN,
      "tax_identifier",
      "vietnam-tax-code-context",
      0.94,
      {
        contextKeywords: TAX_CONTEXT,
        validDigits: (digits) => digits.length === 10 || digits.length === 13,
      },
    ),
    ...spansFromPattern(
      text,
      BANK_ACCOUNT_PATTERN,
      "bank_account_number",
      "vietnam-bank-account-context",
      0.9,
      {
        contextKeywords: BANK_CONTEXT,
        validDigits: (digits) => digits.length >= 8 && digits.length <= 19,
      },
    ),
    ...spansFromPattern(
      text,
      OTP_PATTERN,
      "one_time_code",
      "vietnam-otp-context",
      0.92,
      {
        contextKeywords: OTP_CONTEXT,
        validDigits: (digits) => digits.length >= 4 && digits.length <= 8,
      },
    ),
  ]
}
