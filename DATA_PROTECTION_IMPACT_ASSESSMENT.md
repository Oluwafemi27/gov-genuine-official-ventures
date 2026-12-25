# GOV data protection impact assessment checklist

**Status:** Draft for owner and counsel review. **Do not treat this checklist as legal approval.**

## 1. Processing description

- [ ] List every field in the Cosmos school document and every Blob container/prefix.
- [ ] Record who enters each field and who can read it.
- [ ] Record the purpose and lawful basis for pupil records, guardian phones, enquiries, KYC, location evidence, and public school content.
- [ ] Confirm the school gives parents/guardians an understandable notice before collecting pupil data.
- [ ] Confirm public testimonials and uploaded documents have consent and contain no unnecessary child identifiers.

## 2. Necessity and minimisation

- [ ] Do not require a guardian phone unless the school chooses the result-verification workflow.
- [ ] Do not publish pupil names, class registers, guardian phones, scores, or teacher identity fields through the anonymous school-site endpoint.
- [ ] Keep KYC documents in the private Blob container and serve them only with short-lived authorized URLs.
- [ ] Enforce per-file and per-school quotas.
- [ ] Define retention periods per data category and test deletion paths.

## 3. Risk assessment

| Risk | Existing control | Owner | Residual action |
|---|---|---|---|
| Public exposure of pupil data | Allowlisted public projection; single-student reports | Engineering | Review every new public field |
| Cross-school access | Owner/teacher authorization and folder checks | Engineering | Add authorization regression tests |
| Flooding/OTP abuse | Shared Cosmos counter plus Front Door WAF rate rule | Platform | Tune thresholds and monitor |
| Blob accumulation | Quota and individual/prefix deletion | Engineering | Reconcile orphaned objects periodically |
| KYC disclosure | Private container and reviewer audit | Platform | Quarterly access review |
| Lost/deleted data | Cosmos and Blob backups/lifecycle | Operations | Test restore and document RPO/RTO |
| Incorrect public publishing | Explicit website publication state | School owner | Add owner preview/publish checklist |

## 4. Data-subject and school controls

- [ ] Publish privacy notice, terms, guardian notice, and support contact.
- [ ] Provide access, correction, export, restriction, and deletion request procedures.
- [ ] Provide an owner control to unpublish the school website and remove individual uploads.
- [ ] Explain that Azure backup copies may follow separate retention windows.
- [ ] Record school owner confirmation before publishing testimonials or public documents.

## 5. Security and operations

- [ ] Keep DATA_SECRET, Cosmos keys, Blob keys, payment keys, and Sentry DSN server-only.
- [ ] Use HTTPS, TLS 1.2+, short-lived SAS, least-privilege reviewer access, and named accounts.
- [ ] Ensure logs contain no pupil names, guardian phones, NIN/BVN values, or document contents.
- [ ] Monitor failed authorization, quota, upload, deletion, and public lookup events.
- [ ] Run the Chromium E2E suite and service tests in CI.
- [ ] Review the DPIA after a major feature, provider, schema, or publication-flow change.

## Approval record

- Privacy lead: ____________________ Date: __________
- School representative: ____________ Date: __________
- Nigerian privacy counsel: _________ Date: __________
