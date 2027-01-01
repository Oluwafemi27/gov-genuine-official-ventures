# Testimonials and transcripts: privacy-first product plan

## Product boundary

Testimonials and individual transcripts are school-issued records, not public-school-website content. A school may create and maintain a record in the authenticated **Verified records** area, but it must never be published through the public website editor, the public school API, search indexing, or an anonymous document listing. A testimonial is not a public endorsement unless its author has independently consented to that use.

The public school website should contain general school information, public photos, admissions details, and school-authored news. It must not contain student-level transcripts, testimonial files, or unverified parent/alumni quotes. Existing website data for these fields is intentionally ignored by public responses.

## Record lifecycle

1. **Prepare:** an authorised school owner issues the document using the school’s own records. The issuer confirms the recipient, class/session (when applicable), issue date, reference number, accuracy, and lawful basis. Collect no extra student data.
2. **Upload privately:** upload a PDF or supported image to the school-scoped private document container. Validate actual uploaded size and file type on the server. Keep the original private; do not put a blob URL in website fields.
3. **Register:** save only the minimum verification metadata (kind, title, recipient, reference, issuer school, issue date, creation time) with a cryptographically unguessable verification code. The source file remains in private storage.
4. **Share intentionally:** give the recipient the GOV verification link/code directly. Do not list codes on a public school page. A code is a bearer reference: anyone who receives it can check the record, so it must not be guessable or enumerable.
5. **Verify:** the checker confirms that the issuing school and record are current, shows only the minimum information needed to identify the document, and returns a short-lived read link only after a valid code. It must not expose unrelated student records or results.
6. **Correct or revoke:** the owner may remove an erroneous record; removal deletes the private source and invalidates the code. Keep an audit trail of issue/removal events without storing the document contents in logs.
7. **Retain and delete:** apply a school-defined retention period consistent with legal and safeguarding obligations. School deletion removes private blobs and verification records; failed file cleanup must remain visible and retryable.

## Permissions and safeguards

- Owners can issue and revoke school credentials. Teachers and students cannot upload or publish official credentials through the student portal.
- Student and guardian pages are read-only. Corrections to school records are made by authorised staff in their own dashboard.
- Verification links reveal no full grades, contact details, guardian phone numbers, or sibling/classmate records.
- Keep rate limits, secure transport, short-lived storage links, access logging, and clear privacy notices. Do not use documents or testimonial text for marketing without separate, recorded consent.
- Show an explicit confirmation before sharing a document link and explain that anyone with the code can verify the limited record details.

## Delivery and acceptance criteria

- Public school responses and rendered school pages omit testimonial and transcript uploads, including legacy values.
- A private upload is not visible without its verification code; a removed record no longer verifies and its source file is deleted.
- Student portal actions cannot change profile fields or upload/remove photos. Owners and assigned teachers edit official student records from their school dashboards.
- Public verification returns current status and minimal identity metadata only; it never returns detailed marks.
- Exercise the lifecycle with service tests and a mobile browser journey before production rollout. Confirm storage deletion, short-lived link expiry, provider configuration, retention, and consent wording in staging.
