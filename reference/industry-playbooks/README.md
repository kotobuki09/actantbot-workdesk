# Industry playbook reference

This dependency-free Node.js ES module lets an integrator list and retrieve
structured examples derived only from [the industry playbook guidance](../../docs/industry-playbooks.md).
It is illustrative reference data, **not** the production WorkDesk app,
auto-installable runbook packs, policies, or certified procedures. It does not
perform actions or provide an integration with WorkDesk. Local owners must
review and approve guidance, safeguards, and escalation routes before use.
The source guidance remains authoritative; update this reference when it changes.

Requires Node.js 18 or newer. For example, in an ES module located at the
repository root:

```js
import { getPlaybook, listPlaybooks, REFERENCE_NOTICE } from "./reference/industry-playbooks/playbooks.mjs"

console.log(REFERENCE_NOTICE)
console.log(listPlaybooks())
const healthcare = getPlaybook("healthcare")
console.log(healthcare.stopAndEscalate)
```

`listPlaybooks()` returns an array of `{ id, title, purpose }` summaries in
documented order. IDs are `office`, `finance`, `healthcare`, and `manufacturing`.
`getPlaybook(id)` uses exact, case-sensitive IDs and returns `undefined` for an
unknown ID. Each result includes `id`, `title`, `purpose`, and arrays of strings:

- `initialScope`: example scenarios;
- `sharedSetup`: setup shared by all four examples;
- `localSetup`: industry-specific owners and configuration;
- `exampleFlow`: an illustrative flow, not an executable procedure;
- `safety`: shared and industry-specific boundaries;
- `stopAndEscalate`: conditions and escalation guidance.

Each call returns independent data, so modifying a result does not change the
catalog or another result. No HTTP service, persistence, installation mechanism,
or dependencies are included.

Run the tests from the repository root:

```bash
node --test reference/industry-playbooks/playbooks.test.mjs
```
