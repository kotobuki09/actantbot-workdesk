# WorkDesk industry playbooks

These playbooks show how an organization could configure WorkDesk for common
workplace scenarios. They are **showcase examples**, not ready-to-deploy
policies, certified industry solutions, or evidence of a customer deployment.
The application source, industry packs, and production images are not included
in this public repository.

For a small, dependency-free library that lists and retrieves structured
versions of these examples, see the [industry playbook reference](../reference/industry-playbooks/README.md).
It is illustrative data, not the production application, an auto-installable
runbook pack, a policy, or a certified procedure.

WorkDesk has an office runbook catalog and lab-tested vertical pack work for
finance, healthcare, and manufacturing. Availability, content, and integration
depend on the release supplied to the operator. Validate them in your own
environment before making them available to employees.

## Shared setup

1. **Name the owners.** Assign an operational owner, a security owner, an
   approver for each request type, and a backup escalation contact.
2. **Choose a narrow scope.** Select the employee groups, scenarios, approved
   guidance, and support channels for the pilot. Exclude privileged actions
   and workflows that have not been reviewed.
3. **Configure access and policy.** Map identity-provider groups and review
   WorkDesk and kernel permissions with the relevant owners. Confirm that
   sensitive reports reach only authorized responders.
4. **Review content and data.** Approve each runbook locally; record its owner,
   version, review date, stop conditions, and escalation route. Collect only
   the minimum information needed. Never ask for passwords or one-time codes.
5. **Verify the actual integration.** Use an approved release and connector.
   The documented lab ticket connector is a mock; its receipt is not evidence
   that a real ticket, access change, or payment occurred.
6. **Test before rollout.** In a staging environment, test allowed and denied
   users, confirmation, escalation, unavailable services, and receipt
   reconciliation. Record the release, results, open issues, and approvals.
   If a provider result is unknown, reconcile it before claiming completion.
7. **Operate and review.** Train employees on the manual fallback, monitor
   access and incident handling, and review content when owners, systems, or
   policies change. Follow the [operations guide](operations.md).

Use the four bot surfaces according to their approved local scope: IT for
troubleshooting, Secure for security intake, Access for access requests, and
Know for approved operational knowledge. A request or receipt does not by
itself grant access, authorize a payment, or prove an external action occurred.

## Office and employee support

**Purpose:** Give employees a consistent starting point for routine IT support.

**Initial scope:** Connectivity, email, meetings, device issues, onboarding,
software requests, and suspected phishing.

**Local setup:** The IT service owner approves the guidance and support queue.
The identity owner defines who can submit access requests; security owns the
incident escalation path. Publish only organization-approved help content.

**Example flow:** An employee reports a connection problem to IT, follows
approved checks, and contacts the service desk if the problem persists. A
suspected phishing message goes to the security process instead of being
forwarded through an unapproved channel.

**Stop and escalate:** A step requests a password or code, needs administrator
privileges, or could change a security control. The employee stops and contacts
the responsible team.

## Finance operations

**Purpose:** Support employees handling suspicious payment requests and
accounting-system access problems.

**Initial scope:** Impersonation reports, unusual payment requests, and
accounting or enterprise resource planning access requests.

**Local setup:** Finance defines independent verification and payment
authorization; security owns suspected fraud reports; the application owner
approves access changes. Configure separate routing and permissions for each.
WorkDesk is not a payment system.

**Example flow:** For an unusual payment request, the employee pauses the
payment and uses the organization's independent verification process. They
report concerns to finance and security through approved channels. Any payment
decision remains with the authorized finance process.

**Stop and escalate:** Details do not match approved records, pressure prevents
verification, or funds may already have moved. Contact finance and security
immediately; use the organization's established bank-contact procedure when
needed.

## Healthcare

**Purpose:** Route IT and privacy concerns while keeping clinical decisions
with qualified staff.

**Initial scope:** Electronic health record access problems, suspected patient
information exposure, and connected-device support requests.

**Local setup:** Clinical operations, privacy, security, and medical-device
owners approve the workflow and restricted escalation routes. Define what
information may be recorded and the approved downtime and patient-safety
procedures. Do not enter patient information into a general support chat.

**Example flow:** An employee who suspects an information exposure stops
sharing the information and contacts the approved privacy or security team.
Provide only the minimal non-patient details allowed by local policy.

**Stop and escalate:** Patient care may be affected, a device behaves
unexpectedly, or sensitive information has been exposed. Follow the
organization's patient-safety and incident procedures immediately; do not
reconfigure a clinical device based on this playbook.

## Manufacturing

**Purpose:** Coordinate support for production and operational technology
issues without replacing site safety procedures.

**Initial scope:** Production interruption reporting, suspected control-system
security incidents, and scheduled maintenance coordination.

**Local setup:** The site safety lead, operations lead, maintenance owner, and
security team define approved reporting channels, contacts, and authority.
Control-system access and emergency procedures remain under site control.

**Example flow:** An employee observes an unusual control-system condition,
avoids unapproved interaction with equipment, and alerts the site operations
and security teams through an unaffected approved channel.

**Stop and escalate:** People or equipment may be at risk. Follow site emergency
procedures and training immediately. Do not use WorkDesk as a substitute for
an emergency stop, equipment isolation, or an authorized responder.

## Pilot acceptance record

Before any pilot, the local owner should record:

| Item | Required evidence |
| --- | --- |
| Scope | Sites, employee groups, scenarios, and exclusions |
| Accountability | Named owners, approvers, responders, and backups |
| Safeguards | Approved runbooks, permissions, stop conditions, and manual fallback |
| Verification | Release identifier, staging results, connector status, and unresolved issues |
| Approval | Relevant business, security, and domain-owner sign-off and next review date |

These examples do not establish regulatory compliance. Each organization must
assess its own legal obligations, safety requirements, and deployment controls.
