# Teacher Dashboard ↔ School Owner Integration Audit

**Project reviewed:** GOV Genuine Official Ventures (`gov-v2.zip`)  
**Audit date:** 17 December 2026  
**Scope:** Teacher and owner navigation, class assignment, shared school data, student/result editing, submission/review/return/sign/publish workflow, notifications, API permissions, concurrency, and regression tests.

## Summary

The app has a complete core lifecycle in its design: an owner invites a teacher; the teacher joins through an identity-bound invite; the owner assigns a class; the teacher records students and results; and the owner reviews, signs, and publishes results. The backend already isolates teacher reads to assigned classes and prevents teachers from using owner-wide state writes.

The audit found implementation defects that broke that lifecycle in real use: multiple assignments were inaccessible in the teacher UI; an exposed student-removal action was rejected by the API; teacher saves could overwrite newer owner data; score bounds and submission completeness were enforced only in the browser; teacher name changes were not persisted; and the owner/teacher views could remain stale while open. These were corrected and regression-tested.

## Pages and key components in scope

- **Owner:** `#dashboard`, `#classes`, `#klass`, `#team`, `#alerts`, `#admin`, `#profile`, `#account`.
- **Teacher:** `#tdash`, `#klass`, `#tnotifs` (added), `#profile`.
- **Shared result process:** class register and student profile, subject/score entry, teacher submission, owner return with feedback, owner approval/signature, publish/unpublish, parent result portal, and QR verification.
- **Integration layers:** `frontend/app/index.html` (single-page views/actions), `frontend/app/gov-features.js` (server hydration, writes, refresh), `api/service.js` (authorization and business rules), and `test/service.test.js` (service regression coverage).

## Changes made

1. **Multiple assigned classes are usable.** Teachers now have an assigned-class selector on their dashboard and class editor. The selected class survives server refreshes. The owner’s teacher roster now lists every assigned class rather than only the first.
2. **Teacher writes use optimistic concurrency.** Teacher saves carry the server version and are rejected as stale if the owner or another device changed the school first. The client reloads the latest state instead of silently overwriting it.
3. **Server-side result validation added.** The API checks roster shape and size, duplicate/empty student names, score/student/subject correspondence, CA (0–40) and exam (0–60) ranges, and complete scores before submission. Browser-only validation is no longer the security boundary.
4. **Student removal works for assigned teachers.** The existing teacher UI action is now supported by the API with version checking and the existing re-indexing behavior.
5. **Teacher profile names persist.** The teacher endpoint accepts and validates a teacher’s updated name; it previously saved other profile fields but silently dropped the name.
6. **Notifications are stable and discoverable.** Teacher notices are keyed to the member’s stable ID rather than only a mutable team-array index. A teacher notification-history page was added, and the dashboard links to it when there is more history.
7. **Return/correction is actionable.** Owners must provide a correction note when returning results. The note is shown in the teacher’s dashboard/class editor and is cleared when corrected results are resubmitted. Every changed resubmission refreshes the owner notification.
8. **Open dashboards stay in sync.** Owner overview/editor screens and teacher overview/notification screens refresh periodically when no form is being edited. The refresh avoids disrupting active inputs.
9. **Obsolete OTP route is safe.** The inactive phone-code sign-in screen referenced an auth method not implemented by the current Entra flow. Direct visits now explain that phone-code login is unavailable and link to the supported sign-in route instead.

## Verification performed

The earlier teacher-owner run passed **15 tests**. The current full build passes **18 service/markup/syntax tests**, including the earlier teacher-owner cases plus location validation, KYC location-handler presence, and linked-record cleanup on school deletion.

The browser journey in `test/e2e.py` was attempted again, but the sandbox does not have the Playwright Chromium executable installed. It stops before launching the test; this is an environment limitation, not a passing browser test. No live Azure, Cosmos DB, Entra, Blob Storage, Paystack, or Termii environment was available, so deployment-level behavior still needs an integration run.

## Remaining gaps and release follow-ups

### P1 — Browser E2E and deployment validation

Provision Chromium in CI or the test environment and run `test/e2e.py` against the deployed Function API and Entra configuration. Exercise both one-class and multi-class teacher accounts, class reassignment/removal, correction/resubmission, and simultaneous owner/teacher edits. Current passing tests validate service rules but do not render the app in a real browser.

### P2 — Assignment and workload management

The owner can assign teachers from a class editor, and the roster now shows all assignments. There is not yet an owner dashboard queue or filter for **unassigned classes**, nor a quick-assign control from the list. Add a class assignment overview/queue if owners manage many classes.

### P2 — Notification delivery

The app now provides in-app teacher notification history and automatic refresh. It does not send email, push, or SMS notifications for new assignments, returned results, approvals, or publishing. Product/operations should specify whether in-app-only notices are sufficient.

### P2 — Account recovery and identity support

Authentication is delegated to Microsoft Entra External ID. The application has no separate account-recovery flow; verify password reset/recovery in the configured Entra tenant for both owners and teachers.

### P2 — Account deletion and privacy/legal readiness

The existing release notes state that deleting a school account does not yet delete its uploaded files. Privacy and Terms are draft wording and require legal review. Resolve the file-retention/deletion policy before production launch.

### P3 — Required result fields and workflow policy

Scores are required for submission. Attendance, comments, affective development, and skills are tracked in the checklist but are not currently required by the server. Decide and document which report fields are mandatory, then align the dashboard checklist and API validation.

## Recommended release gate

Do not treat this code audit as production certification. Before release, run the browser E2E suite with Chromium and execute a staging integration test using the actual Entra redirect configuration, Cosmos conditional writes, Blob SAS uploads, verification approval, parent result lookup, and the enabled SMS/payment providers.
