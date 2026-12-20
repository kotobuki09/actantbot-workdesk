import assert from "node:assert/strict"
import test from "node:test"

import { getPlaybook, listPlaybooks, REFERENCE_NOTICE } from "./playbooks.mjs"

test("lists the four documented industries and retrieves structured examples", () => {
  const summaries = listPlaybooks()
  assert.deepEqual(summaries.map(({ id }) => id), [
    "office", "finance", "healthcare", "manufacturing",
  ])
  for (const summary of summaries) {
    const playbook = getPlaybook(summary.id)
    assert.deepEqual(
      { id: playbook.id, title: playbook.title, purpose: playbook.purpose },
      summary,
    )
    for (const field of ["initialScope", "sharedSetup", "localSetup", "exampleFlow", "safety", "stopAndEscalate"]) {
      assert.ok(Array.isArray(playbook[field]) && playbook[field].length > 0, `${summary.id}: ${field}`)
      assert.ok(playbook[field].every((item) => typeof item === "string" && item.length > 0))
    }
  }
  assert.match(REFERENCE_NOTICE, /illustrative/i)
  assert.match(REFERENCE_NOTICE, /not.*production/i)
})

test("keeps the documented domain-specific safety and escalation boundaries", () => {
  const office = getPlaybook("office")
  assert.match(office.stopAndEscalate.join(" "), /password|code/i)
  assert.match(office.exampleFlow.join(" "), /phishing/i)

  const finance = getPlaybook("finance")
  assert.match(finance.safety.join(" "), /not a payment system/i)
  assert.match(finance.exampleFlow.join(" "), /independent verification/i)
  assert.match(finance.stopAndEscalate.join(" "), /finance and security/i)

  const healthcare = getPlaybook("healthcare")
  assert.match(healthcare.safety.join(" "), /patient information/i)
  assert.match(healthcare.stopAndEscalate.join(" "), /patient.safety/i)
  assert.match(healthcare.stopAndEscalate.join(" "), /do not reconfigure/i)

  const manufacturing = getPlaybook("manufacturing")
  assert.match(manufacturing.stopAndEscalate.join(" "), /emergency procedures/i)
  assert.match(manufacturing.safety.join(" "), /emergency stop/i)
})

test("provides shared review, permissions, reconciliation, and fallback guidance", () => {
  const shared = getPlaybook("office").sharedSetup.join(" ")
  for (const requirement of [/owner/i, /permissions/i, /never ask for passwords/i, /reconcile/i, /manual fallback/i]) {
    assert.match(shared, requirement)
  }
})

test("unknown or non-string identifiers do not resolve", () => {
  for (const id of ["unknown", "Office", "", "__proto__", null, undefined, 42]) {
    assert.equal(getPlaybook(id), undefined)
  }
})

test("callers cannot mutate the catalog through returned data", () => {
  const original = getPlaybook("office")
  const summaries = listPlaybooks()
  summaries[0].title = "changed"
  summaries.pop()
  const copy = getPlaybook("office")
  copy.sharedSetup[0] = "changed"
  copy.initialScope.push("changed")
  assert.deepEqual(getPlaybook("office"), original)
  assert.equal(listPlaybooks().length, 4)
  assert.equal(listPlaybooks()[0].title, original.title)
  assert.notEqual(getPlaybook("finance").sharedSetup[0], "changed")
})
