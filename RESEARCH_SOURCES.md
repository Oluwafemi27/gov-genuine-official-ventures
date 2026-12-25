# Research source notes

Collected 17 December 2026 for GOV product and engineering audit.

## Browser location capture

- MDN Geolocation API: requires a secure context (HTTPS), explicit user permission, and may be blocked by Permissions Policy. Permissions API can report `granted`, `denied`, or `prompt`. Position includes timestamp and accuracy. https://developer.mozilla.org/en-US/docs/Web/API/Geolocation_API
- MDN `getCurrentPosition()`: HTTPS + explicit permission; options `enableHighAccuracy`, `timeout`, and `maximumAge`; use error callback for failures. `maximumAge: 0` requests a non-cached current position. https://developer.mozilla.org/en-US/docs/Web/API/Geolocation/getCurrentPosition
- Android Developers: WebView geolocation access is origin-scoped and requires handling `WebChromeClient.onGeolocationPermissionsShowPrompt()` when permission is unset. A browser app embedding WebView must grant the origin. https://developer.android.com/reference/android/webkit/GeolocationPermissions

## Nigerian privacy and school data

- NDPC, Nigeria Data Protection Act General Application and Implementation Directive 2025: expects policies/notices, rights handling, security schedules, breach reporting, DPIAs for high-risk processing and for vulnerable data subjects/new technology cases, and processor agreements. https://ndpc.gov.ng/wp-content/uploads/2025/07/NDP-ACT-GAID-2025-MARCH-20TH.pdf
- NDPC, “NDPC Educates Private Schools on Protecting Sensitive Data of Young Nigerians” (10 July 2025): notes that students are data subjects whose rights must be respected and schools act as controllers. https://ndpc.gov.ng/ndpc-educates-private-schools-on-protecting-sensitive-data-of-young-nigerians/
- Nigeria Data Protection Act 2023 (Act text): recognizes location data as personal data; includes provisions on children, security, DPIA and data-subject rights. https://ndpc.gov.ng/wp-content/uploads/2024/03/Nigeria_Data_Protection_Act_2023.pdf

## Accessibility

- W3C WCAG 2.2: Target Size (Minimum) requires pointer targets to be at least 24 by 24 CSS pixels subject to stated exceptions; status messages should communicate result, progress and error changes to assistive technology. https://www.w3.org/TR/WCAG22/

## Low-connectivity operation

- UNESCO SDG4 Knowledge Hub case on low-connectivity learning: mobile-friendly, low-bandwidth methods and flexible delivery support participation in low-connectivity contexts; this is an illustrative case, not a universal impact study. https://www.unesco.org/sdg4education2030/en/knowledge-hub/breaking-barriers-through-low-connectivity-learning-expanding-education-access-fragile-contexts
- MDN PWA offline/background operation: service workers can cache application resources and implement offline behavior; cache-first can serve stale data while network-first favors fresh server data; background sync retries are limited and browser-dependent. https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Guides/Offline_and_background_operation
