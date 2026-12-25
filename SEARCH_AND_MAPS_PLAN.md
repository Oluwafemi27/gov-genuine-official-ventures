# Search and map visibility plan

## Built (phase 1)
- Verified and published schools can have a prebuilt crawler-readable snapshot at `$web/school/<id>/index.html` (title, description, Open Graph, School JSON-LD with address and coordinates). Public map, share, sitemap, and canonical URLs use `/?school=<id>` because the Azure static host is not configured to rewrite `/school/<id>` to the app.
- `sitemap.xml` and `robots.txt` are rewritten on every publish or unpublish.
- `GET /api/public/map` plus a `#map` page (OpenStreetMap/Leaflet) with "schools near me" and Google Maps directions links.
- Coordinates are public only for verified, published schools. `mapOptOut: true` hides a school from the map. `indexable: false` hides it from search.

## Phase 2: one real domain (about 1 day)
1. Buy the domain (for example govhub.ng) and put it in front of the storage static website with a free CDN/proxy that gives HTTPS (Cloudflare free plan, or Azure Front Door if budget allows).
2. Set `APP_ORIGIN` and `SITE_ORIGIN` to the new origin, redeploy, and re-save or re-approve schools so pages and the sitemap use the new origin.
3. Search Console: add a **Domain property** (DNS TXT) once, then submit `https://<domain>/sitemap.xml` once. Every later school appears through the sitemap with no further action.
4. Bing Webmaster Tools: import from Search Console. Optional IndexNow pings for Bing and Yandex (Google does not use IndexNow).

## Phase 3: subdomains per school (optional)
`name.govhub.ng` needs wildcard DNS and TLS plus host-based routing (Cloudflare wildcard plus a small Worker, or Front Door). The Domain property in phase 2 already covers all subdomains.

## Phase 4: maps beyond GOV
- Google Business Profile, Apple Business Connect and Bing Places cannot be created silently. Add a dashboard checklist with the school's name, address, phone, website and category pre-filled, and links to claim or verify.
- OpenStreetMap: schools can be added to OSM by an editor with an account. GOV should not bulk-import.
