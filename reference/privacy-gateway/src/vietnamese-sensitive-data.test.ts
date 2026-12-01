import assert from "node:assert/strict"
import test from "node:test"

import { PrivacyTokenizer } from "./privacy-gateway.ts"
import { createVietnameseSensitiveSpanDetector } from "./vietnamese-sensitive-data.ts"

const tokenizer = () => new PrivacyTokenizer({
  scope: { tenantId: "tenant-demo", requestId: "request-vi" },
  detectors: [createVietnameseSensitiveSpanDetector()],
})

test("vietnamese detector: common mobile formats are tokenized as phone numbers", () => {
  const result = tokenizer().tokenizeText("Gọi 0912 345 678 hoặc +84 912 345 679")

  assert.doesNotMatch(result.text, /0912 345 678/)
  assert.doesNotMatch(result.text, /912 345 679/)
  assert.equal(result.countsByType.phone_number, 2)
})

test("vietnamese detector: CCCD requires context and is typed as national id", () => {
  const sensitive = tokenizer().tokenizeText("CCCD của anh là 079123456789, vui lòng kiểm tra")
  const plain = tokenizer().tokenizeText("Mã lô hàng 079123456789 đã nhập kho")

  assert.doesNotMatch(sensitive.text, /079123456789/)
  assert.equal(sensitive.countsByType.national_id, 1)
  assert.equal(plain.countsByType.national_id ?? 0, 0)
})

test("vietnamese detector: tax code requires tax context", () => {
  const sensitive = tokenizer().tokenizeText("Mã số thuế: 0312345678-001")
  const plain = tokenizer().tokenizeText("Số tham chiếu 0312345678-001")

  assert.doesNotMatch(sensitive.text, /0312345678-001/)
  assert.equal(sensitive.countsByType.tax_identifier, 1)
  assert.equal(plain.countsByType.tax_identifier ?? 0, 0)
})

test("vietnamese detector: bank account requires banking context", () => {
  const sensitive = tokenizer().tokenizeText("Chuyển vào số tài khoản 1234567890123 tại ngân hàng")
  const plain = tokenizer().tokenizeText("Mã kiểm kê 1234567890123 trong kho")

  assert.doesNotMatch(sensitive.text, /1234567890123/)
  assert.equal(sensitive.countsByType.bank_account_number, 1)
  assert.equal(plain.countsByType.bank_account_number ?? 0, 0)
})

test("vietnamese detector: OTP requires verification context and ignores bare years", () => {
  const sensitive = tokenizer().tokenizeText("Mã xác thực của bạn là 482913")
  const plain = tokenizer().tokenizeText("Năm 2026 có nhiều thay đổi")

  assert.doesNotMatch(sensitive.text, /482913/)
  assert.equal(sensitive.countsByType.one_time_code, 1)
  assert.equal(plain.countsByType.one_time_code ?? 0, 0)
})

test("vietnamese detector: unaccented operator context still matches", () => {
  const result = tokenizer().tokenizeText("so tai khoan 12345678901 va ma xac nhan 482913")

  assert.equal(result.countsByType.bank_account_number, 1)
  assert.equal(result.countsByType.one_time_code, 1)
  assert.doesNotMatch(result.text, /12345678901/)
  assert.doesNotMatch(result.text, /482913/)
})
