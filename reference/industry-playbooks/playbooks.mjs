/**
 * Illustrative examples derived from docs/industry-playbooks.md, not the
 * production WorkDesk app, installable runbook packs, policies, or certified procedures.
 */
export const REFERENCE_NOTICE =
  "Illustrative examples only: not the production WorkDesk app, auto-installable runbook packs, policies, or certified procedures."

const sharedSetup = [
  "Assign an operational owner, security owner, approver for each request type, and backup escalation contact.",
  "Choose a narrow pilot scope covering employee groups, scenarios, approved guidance, and support channels; exclude privileged and unreviewed workflows.",
  "Map identity-provider groups and review WorkDesk and kernel permissions with owners; restrict sensitive reports to authorized responders.",
  "Approve each runbook locally and record its owner, version, review date, stop conditions, and escalation route. Collect only the minimum information needed; never ask for passwords or one-time codes.",
  "Use an approved release and connector. The documented lab ticket connector is a mock; its receipt does not prove a real ticket, access change, or payment.",
  "Test allowed and denied users, confirmation, escalation, unavailable services, and receipt reconciliation in staging. Record the release, results, open issues, and approvals; reconcile unknown provider results before claiming completion.",
  "Train employees on the manual fallback, monitor access and incident handling, and review content when owners, systems, or policies change.",
]

const sharedSafety = [
  "Use IT for troubleshooting, Secure for security intake, Access for access requests, and Know for approved operational knowledge, within their approved local scope.",
  "A request or receipt does not itself grant access, authorize payment, or prove an external action occurred.",
]

const playbooks = [
  {
    id: "office",
    title: "Office and employee support",
    purpose: "Give employees a consistent starting point for routine IT support.",
    initialScope: [
      "Connectivity, email, meetings, device issues, onboarding, software requests, and suspected phishing.",
    ],
    localSetup: [
      "The IT service owner approves guidance and the support queue; the identity owner defines who can submit access requests; security owns the incident escalation path.",
      "Publish only organization-approved help content.",
    ],
    exampleFlow: [
      "An employee reports a connection problem to IT, follows approved checks, and contacts the service desk if it persists.",
      "A suspected phishing message goes to the security process instead of being forwarded through an unapproved channel.",
    ],
    safety: [
      "Stop if a step requests a password or code, needs administrator privileges, or could change a security control.",
    ],
    stopAndEscalate: [
      "If a step requests a password or code, needs administrator privileges, or could change a security control, stop and contact the responsible team.",
    ],
  },
  {
    id: "finance",
    title: "Finance operations",
    purpose: "Support employees handling suspicious payment requests and accounting-system access problems.",
    initialScope: [
      "Impersonation reports, unusual payment requests, and accounting or enterprise resource planning access requests.",
    ],
    localSetup: [
      "Finance defines independent verification and payment authorization; security owns suspected fraud reports; the application owner approves access changes.",
      "Configure separate routing and permissions for each.",
    ],
    exampleFlow: [
      "For an unusual payment request, pause the payment and use the organization's independent verification process.",
      "Report concerns to finance and security through approved channels; the authorized finance process retains the payment decision.",
    ],
    safety: [
      "WorkDesk is not a payment system; payment decisions remain with the authorized finance process.",
    ],
    stopAndEscalate: [
      "If details do not match approved records, pressure prevents verification, or funds may already have moved, contact finance and security immediately; use the established bank-contact procedure when needed.",
    ],
  },
  {
    id: "healthcare",
    title: "Healthcare",
    purpose: "Route IT and privacy concerns while keeping clinical decisions with qualified staff.",
    initialScope: [
      "Electronic health record access problems, suspected patient information exposure, and connected-device support requests.",
    ],
    localSetup: [
      "Clinical operations, privacy, security, and medical-device owners approve the workflow and restricted escalation routes.",
      "Define what information may be recorded and the approved downtime and patient-safety procedures.",
    ],
    exampleFlow: [
      "If information exposure is suspected, stop sharing the information and contact the approved privacy or security team.",
      "Provide only the minimal non-patient details allowed by local policy.",
    ],
    safety: [
      "Do not enter patient information into a general support chat; clinical decisions remain with qualified staff.",
    ],
    stopAndEscalate: [
      "If patient care may be affected, a device behaves unexpectedly, or sensitive information has been exposed, follow the organization's patient-safety and incident procedures immediately.",
      "Do not reconfigure a clinical device based on this playbook.",
    ],
  },
  {
    id: "manufacturing",
    title: "Manufacturing",
    purpose: "Coordinate support for production and operational technology issues without replacing site safety procedures.",
    initialScope: [
      "Production interruption reporting, suspected control-system security incidents, and scheduled maintenance coordination.",
    ],
    localSetup: [
      "The site safety lead, operations lead, maintenance owner, and security team define approved reporting channels, contacts, and authority.",
      "Control-system access and emergency procedures remain under site control.",
    ],
    exampleFlow: [
      "On observing an unusual control-system condition, avoid unapproved interaction with equipment and alert site operations and security through an unaffected approved channel.",
    ],
    safety: [
      "Do not use WorkDesk as a substitute for an emergency stop, equipment isolation, or an authorized responder.",
    ],
    stopAndEscalate: [
      "If people or equipment may be at risk, follow site emergency procedures and training immediately.",
    ],
  },
]

/** Return summaries in documented order. Returned values are independent copies. */
export function listPlaybooks() {
  return playbooks.map(({ id, title, purpose }) => ({ id, title, purpose }))
}

/** Return a complete example for an exact, case-sensitive ID, or undefined. */
export function getPlaybook(id) {
  const playbook = playbooks.find((entry) => entry.id === id)
  if (!playbook) return undefined
  return structuredClone({
    ...playbook,
    sharedSetup,
    safety: [...sharedSafety, ...playbook.safety],
  })
}
