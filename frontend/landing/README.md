# GOV — Landing Page

The public marketing site for **GOV (Genuine Official Ventures)**, the
school-management and verified-result platform for Nigerian schools.

Rebuilt from the Empirea landing-page template and rewritten in TypeScript:
every section is a React component, there is no hand-written HTML, and the
content lives in typed data modules under `src/data`.

## Run it

```bash
npm install
npm run dev        # http://127.0.0.1:5173
npm run build      # type-check + palette guard + production bundle
npm run preview    # serve the production build
```

## Where it is published

The CI workflow (`.github/workflows/deploy.yml` in the repository root) builds
this app and uploads it to the Azure Storage static website **alongside** the
GOV app:

| Path | Serves |
| --- | --- |
| `/` | The GOV app — sign in, dashboards, `#student`, `#portal`, `#join-…`. |
| `/landing/` | This marketing site. |

The app has to keep the origin root, because public school pages are shared as
`origin/?school=<id>#student` and those links are already in parents' hands. The
marketing site is published under `/landing/`; signed-out visitors on `/` or
`#landing` are redirected there by the app. There is no duplicate app homepage.

Vite runs with a **relative base**, so the same build works at a domain root
and under a sub-path. Assets are resolved through `src/lib/paths.ts` — never
hard-code an absolute `/images/...` path.

Links back into the app use `appLink('login')` from the same module. They
resolve to `/#login` by default; set `VITE_GOV_APP_URL` when the app lives on
another origin.

```bash
VITE_GOV_APP_URL=https://privateschools.tech npm run build
```

## Layout

```
src/
  components/      one file per landing-page section
  data/            typed content: roles, features, testimonials, navigation
  lib/
    palette.ts     the GOV palette and the role -> shade assignment
    color.ts       colour maths (contrast, tinting, darkening)
    paths.ts       sub-path-safe asset and app-link helpers
  styles/fonts.css self-hosted Fraunces + Public Sans (generated)
public/
  icons/           Simple Icons glyphs (vendored)
  images/          photography
  fonts/           webfonts (vendored)
scripts/
  build-icons.mjs  regenerates the typed icon registry from public/icons
  build-fonts.mjs  re-vendors the webfonts
  check-palette.mjs enforces the role-shade rules
```

## The role-shade rule

Each role owns exactly one shade from the GOV palette, assigned in palette
order, and no two roles share a shade:

| Role | Shade | Hex |
| --- | --- | --- |
| School Owner | Quetzal Emerald | `#087F55` |
| Teacher | Iridescent Green | `#16A879` |
| Bursar | Tropical Teal | `#087E83` |
| Student | Brilliant Turquoise | `#36C6C5` |
| Parent / Guardian | Crimson Red | `#B92E3A` |
| Visitor | Forest Shadow | `#123D32` |

Golden Olive `#A5A34A` and Deep Jungle `#092B25` are the site-chrome colours.

This is enforced, not just documented:

- `src/lib/palette.ts` holds the order as a `const` tuple with a compile-time
  `NoDuplicates` type check — `tsc` fails if two roles are ever given the
  same shade.
- `npm run check:palette` (run by `npm run build`) verifies the palette order,
  uniqueness, the role count, and that **no role shade is hardcoded outside
  `src/lib/palette.ts`**. Role colours must come from `roleTokens(role)`.
- Each role derives its own tint, deep tone and mark from its own hue, so a
  role's gradient never bleeds into another role's surface.

## Credits

- Icons from [Simple Icons](https://github.com/derosavage/simple-icons) (CC0 1.0).
- Fraunces and Public Sans under the SIL Open Font License 1.1.
- Photography from Pexels; photographers are credited in the site footer.
