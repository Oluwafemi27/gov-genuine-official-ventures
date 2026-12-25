# GOV privacy and data-protection process

This document is an operational baseline for a Nigerian school-management service handling children’s education records, guardian contact details, enquiries, and school-owner verification documents. It is not legal advice and must be reviewed by qualified Nigerian privacy counsel before production launch.

## Data inventory and purpose

GOV stores school identity and contact information to publish an owner-approved school website; teacher account identifiers and assignments to provide role-based access; pupil names, class membership, scores, attendance, comments and guardian phone numbers to produce school reports and verify parent requests; enquiries to deliver admissions messages to the school; and KYC documents, location evidence, NIN/BVN references and signatures to support platform verification.

The service must not use pupil records for advertising, profiling, or unrelated analytics. Public pages expose only fields explicitly allowlisted in `api/public.js`. Parent result lookup returns one student report only after the school’s configured verification or payment flow.

## Access and accountability

School owners can access their own school. Teachers can access only assigned classes. Platform reviewers can access verification material only through the reviewer endpoints, and those accesses are audited. Support personnel must use a named account, least privilege, and a ticket reference. Shared accounts are prohibited.

Reviewers must record the decision reason for verification rejection. Owners are responsible for the accuracy and lawful collection of pupil and guardian data and must provide an appropriate notice to families.

## Retention and deletion

- Pupil reports: retain only for the school’s documented educational and legal need; owners should archive or delete old terms when no longer needed.
- Guardian phone numbers: remove when the student leaves or the lookup purpose ends.
- Enquiries: retain only for admissions follow-up and delete stale enquiries.
- KYC documents: retain only for verification, review, appeals, and any documented legal obligation.
- Uploaded school media: owners can delete individual files; deleting a school removes its public and private blob prefixes before the Cosmos record is removed.
- Backups and lifecycle copies: document the Azure backup/lifecycle retention and deletion limitations separately; deletion from the primary record is not a promise that every backup copy disappears immediately.

Deletion requests, access/correction requests, and suspected incidents must be logged with requester, school, scope, identity-verification method, owner/reviewer, decision, and completion time. Escalate suspected child-data breaches immediately to the designated privacy lead and counsel.

## Rights and incident workflow

1. Receive the request through the support channel and create a case ID.
2. Verify the requester without asking for unnecessary pupil data.
3. Determine whether the school owner or GOV is the responsible decision-maker.
4. Export, correct, restrict, or delete only the relevant records.
5. Record exceptions, legal holds, and any residual Azure backup retention.
6. Notify the requester of completion or the reason for refusal.

For an incident, stop further exposure, preserve logs, identify affected schools and data fields, rotate credentials if necessary, apply the fix, and document notification decisions with counsel. Do not put pupil names or KYC documents into normal application logs.

## Release gate

Before production: complete a DPIA, approve the public privacy notice and guardian notice, name a privacy lead, configure Azure retention and access reviews, test owner/teacher isolation, test school and individual-file deletion, test backup restoration, and obtain counsel approval for the lawful basis and cross-provider disclosures.
