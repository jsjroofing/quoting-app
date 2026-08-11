# JSJ Roofing — Field App

A standalone Progressive Web App (PWA) for JSJ Roofing field staff. Single
HTML/JS/CSS file, installable on iOS and Android with no app store, and
works offline once installed.

## What's in this app

- **Leak Report** — guided inspection report + repair quote builder. Captures
  what the inspection was about (leak, mould, ventilation, storm damage,
  general or other), internal photos of where the issue is showing inside,
  roof type + tile profile (NSW profiles grouped by terracotta/concrete, with
  a tile photo fallback if the profile isn't recognised), and access & safety
  requirements for the return job (someone
  home, balcony/man-hole access, EWP + where it parks with photos for strata,
  safety railing)
- **Gutter Clean / Roof Report Quote** — quoting tool for gutter cleans,
  roof reports, or both combined. Quotes carry the tile profile (or tile
  photo) plus access & safety requirements in their scheduling details, so
  the office can see at a glance which jobs can be squeezed in and what to
  arrange with strata
- **Gutter Clean / Roof Report** — completion report for after the work is
  done
- **Roof Inspection Report** — full inspection tool with separate Tile and
  Metal (mud map) workflows; tile roofs also record the tile profile
- **Admin** — passcode-protected (2265) hub for managing pricing, checklist
  items, labour rates, the default downpipe size, and a read-out of how long
  each form step is taking on this device

## Filling forms in faster

The app is thorough by design, which is what makes it slow to fill in. These
features cut the cost of the interactions without removing any of the
questions:

- **Nothing is lost.** Every step change autosaves a draft (so does
  backgrounding the app), and the home screen offers to resume it. Finished
  reports can be reopened and corrected instead of redone from scratch. Photos
  are the one exception — they're too big for localStorage, so a resumed form
  says how many need retaking.
- **Quantities.** Tapping a number field selects it, so typing replaces rather
  than appends; the +/- buttons repeat when held.
- **Next is always under the thumb** — step navigation is pinned to the bottom
  of the screen.
- **The ~50 repair items are grouped** by cluster and each row has a filter, so
  you narrow the list before opening it.
- **Observations suggest their repair.** Ticking "Broken roof tile" offers
  "Replace broken tiles" as a one-tap chip on the quote step. Suggestions are
  never added automatically — you confirm each one and set the quantity.
- **"Same as previous block"** copies an inspection block's quantities so the
  next one is an edit rather than a re-entry.
- **Most-used checklist items** are pinned above each long list once they've
  been used a few times. The full list keeps its original order underneath.

`Admin → Time per step` shows medians for each step so the next round of this
work can be driven by measurements rather than estimates.

## Deployment

This is a static site — no build step, no server required for the app
itself.

1. Host `index.html`, `manifest.json`, `sw.js`, `prices.json`, `_headers`,
   `icon-192.png`, and `icon-512.png` on any static web host (GitHub Pages,
   Netlify, your own server, etc.) over **HTTPS** — this is required for PWA
   install and offline support to work. (`_headers` is Netlify-specific: it
   adds the CORS header that lets the pricing calculator on its own domain
   read `prices.json`.)
2. Open the hosted URL on a phone. Use "Add to Home Screen" (iOS Safari)
   or the install prompt (Android Chrome) to install it like a native app.

`landing.html` is an optional install/download landing page you can host
alongside the app and link to from anywhere — it explains how to install
the app on iOS and Android.

## Prices — `prices.json` is the single source of truth

All default prices (labour rate, gutter-clean rate, admin cost, harness
cost, per-item repair prices, and the pricing calculator's rubbish cost)
live in **`prices.json`** in this repo. Both this app and the pricing
calculator at jsjpricing.netlify.app read it.

**Monthly price update:**

1. Edit `prices.json` on GitHub (or use the **Export prices.json** button
   in this app's Admin hub, which builds the complete file from your
   device's current prices and copies it to the clipboard).
2. Commit to `main`. Netlify deploys automatically.
3. Done — both apps pick up the new prices the next time they're opened
   online. **No `CACHE_VERSION` bump is needed for price-only changes**
   (the service worker always fetches `prices.json` network-first).

Price precedence on each device: admin-panel override (localStorage) →
`prices.json` → hardcoded fallback baked into `index.html`.

**Automatic migration.** Phones that were in use before `prices.json`
existed carry their own prices in localStorage, which would otherwise
keep beating the central file forever. When a device opens the app online
and the central prices have changed, it clears its own copies
automatically and follows the central file — nothing to do on each phone.

The safety rule is per value: a device copy is only cleared when the
central file can actually supply that value. Rates always converge (the
central file always has them). An item price is only cleared when the
central file prices that item — an item left `null` centrally keeps its
device price rather than silently dropping out of quotes. So an all-null
`item_prices` list is harmless: rates still converge, item prices are
left alone, and if items are priced centrally later, devices pick that up
on the next publish.

Between publishes a deliberate admin override wins as usual; the next
change to `prices.json` brings the device back onto the central prices.
Change detection uses a content signature, so it still works if the
`updated` date is forgotten. The **Use central prices on this device**
button in the Admin hub forces it immediately and clears everything,
including item prices the central file leaves `null`.

Note that
clearing a per-item price in the admin panel now means "use the shared
`prices.json` price" rather than "unpriced" — to force $0, enter 0
explicitly. Items that are `null` in `prices.json` and have no device
override remain unpriced and are omitted from quotes, as before.

## Updating the app after deployment

The app uses a service worker (`sw.js`) for offline support. **Whenever
you deploy a code change, bump the `CACHE_VERSION` string at the top of
`sw.js`** (e.g. `jsj-v2` → `jsj-v3`). (Price-only edits to `prices.json`
don't need this — see above.) This forces installed copies of the
app to fetch the new version instead of continuing to serve an old cached
copy. The app will detect the new version and reload automatically the
next time someone opens it with an internet connection.

## AI Polish feature (optional)

The "Polish with AI" button on report screens needs a small proxy server
to work, since the app cannot safely hold an API key itself. See
`ai-polish-proxy/README.md` for full setup instructions — this is optional
and the button stays hidden until configured in Admin.

## Tile profiles

The tile profile dropdown lists the profiles that actually turn up on Sydney
strata roofs, grouped into terracotta and concrete. Terracotta Marseille is
the classic Sydney heritage tile (Wunderlich made them at Rosehill, later
Monier and Bristile); the concrete Marseille copy is long out of production
but still common across the older suburbs. Discontinued Monier/Boral
profiles — Windsor, Macquarie, Bolero — are listed explicitly because those
are the ones the office has to source second-hand rather than order in.

If a roofer doesn't recognise the profile, they can pick **Not sure — photo
taken** and photograph a tile; the maker's name is usually stamped on the
underside. Edit `TILE_PROFILE_GROUPS` in `index.html` to add profiles — keep
the exact strings `Not sure — photo taken` and `Other`, as the report
formatter keys off them.

## Photos

Reports are plain text (pasted into ServiceM8 / email), so photos captured in
the app — internal leak/mould photos, tile profile photos and EWP parking
photos — can't travel inside the copied text. Instead the report text notes
that photos are attached, and the photos themselves are shown on the output
screen in a "Photos" strip so field staff can save/share them alongside the
report. Photos are downscaled on capture and are deliberately **not** stored
in saved reports (base64 images would exhaust localStorage long before the
50-report cap).

## Tests

Automated integration tests live in `tests/` and run the real `index.html`
in jsdom — they walk the wizards exactly like a user and assert on the
generated report/quote text. There is no build step and no test framework to
learn: it's the Node test runner plus jsdom.

```
cd tests
npm install
npm test
```

| File | Covers |
|---|---|
| `pricing.test.mjs` | Labour, materials markup (÷0.3), admin/harness costs, the 8hr=1day rounding, GST. Every figure is hand-computed in the test. |
| `central-prices.test.mjs` | `prices.json` precedence (device override → central → hardcoded), the per-value migration, and `exportPricesJson` round-tripping. |
| `leak-flows.test.mjs` | Multi-leak and multi-unit modes, what carries between leaks, unrelated items, report wording, and the 50-report storage cap. |
| `gutter-flows.test.mjs` | Scope text per screen type, the two-quote debris-filled path, the 35% poor-roof upsell, repairs found, make-safe works. |
| `inspection-flows.test.mjs` | Continuous vs blocks mode, colour prompts, the downpipe sub-flow, urgent/preventative split, and the metal mud map. |
| `jess-feedback.test.mjs` | Inspection type, internal photos, access & safety requirements, and tile profiles. |
| `simplify.test.mjs` | Draft autosave/resume across all four flows, reopening a saved report, observation-driven quote suggestions, the grouped/filtered repair picker, copying an inspection block, downpipe defaults, most-used checklist pinning, and step timing. |

Run them after any change to `index.html`. They are not part of the deployed
site (the app itself remains a static, build-free page), and `tests/` is not
uploaded to the host.

**Keeping them honest.** The suite has been mutation-checked: breaking the
markup divisor, the hours-to-days rounding, the price-migration safety rule,
the checklist de-duplication, the deep copy behind "same as previous block",
the photo stripping in draft snapshots, or the filter that keeps
admin-deleted repairs out of suggestions each makes tests fail. If you change
pricing deliberately, expect `pricing.test.mjs` to fail and update the
hand-computed figures there — that failure is the suite doing its job, not
noise.

## Admin passcode

The Admin section (pricing, checklist items, labour rates) is protected by
a 4-digit passcode: **2265**. This is hardcoded in `index.html` — change
the `PASSCODE` constant there if you need to update it.
