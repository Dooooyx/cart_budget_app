# Cart Budget

Cart Budget is an offline PWA for grocery shopping: set a spending limit, photograph a shelf price tag, confirm the price, and watch the remaining budget drop. No account, no cloud, no ads, no tracking.

---

## Decisions for Review

> [!IMPORTANT]
> Platform and scope below were revised from the first draft. Items marked **Changed** need your sign-off before building.

- **Name**: Cart Budget (placeholder).
- **Platform**: Offline-first installable PWA (React + Vite). **Changed:** the original request was an Android app. A PWA installs on Android from Chrome and runs in standalone mode, but it cannot match a native app for camera control or OCR quality. If you need a real APK, the same UI can later be wrapped with Capacitor (and swap Tesseract for ML Kit) without redesigning.
- **OCR**: On-device `tesseract.js`, fully bundled. **Changed:** the first draft did not say where the WASM core and language data come from. By default tesseract.js downloads them from a CDN at runtime, which would silently break "offline". They must ship with the app and be precached (see Section 4).
- **Theme**: Shelf-label look: cool thermal-paper white, ink black, and shelf-tag yellow. **Changed:** the first draft used cream paper and a vermilion accent, which (a) is a very common AI-default palette, and (b) put the accent (`#C83E2B`) and the over-budget color (`#B3261E`) almost the same red, so "action" and "danger" looked alike.
- **Scope**: **Changed:** trimmed to match "make it simple only". Removed: desktop two-column layout, photo upload, in-app PWA install prompt and iOS install guide, theme toggle (follows system), and a 5-button bottom dock. Kept: trip history, because you confirmed it, but as a plain list.

---

## 1. Overview

- **What it does**: Keeps a live, glanceable remaining balance while you walk the aisles. Enter a budget once, photograph a price tag (or type it), confirm the amount and quantity, and see what is left.
- **Context**: One hand on the cart, one on the phone, bright lighting, weak or no signal, a user in a hurry.
- **Value**: Fewer checkout surprises. Money math is exact (integer minor units). The scan loop is *designed* to be quick, but OCR speed on mid-range phones is unmeasured; the goal is under 5 seconds from shutter to confirm sheet, to be validated in testing, and the user can always skip straight to typing.

---

## 2. User Experience

### Screens (4 total)

1. **Start**: One question, "How much are you spending today?", with a large numeric input, currency shown beside it, and a **Start trip** button. A small text link to **History**. Currency change lives here as a tappable currency code, not in a separate settings screen.
2. **Shopping** (main screen): described below.
3. **Add / Edit sheet** (bottom sheet over Shopping): scan result, candidates, name, quantity.
4. **History**: list of finished trips (date, budget, spent). Tap to view the receipt lines, swipe or tap to delete.

### Shopping screen

- **Hero**: Remaining budget, 56 to 76px, tabular numerals, under the label "Left to spend". Below it, one quiet line: `Spent 42.50 · Budget 100.00 · 6 items`.
- **Receipt list**: Rows separated by dashed hairlines. Each row: name (or "Item 3"), `2 × 4.99` in muted text, right-aligned line total. No cards, no shadows, no icons per row.
- **Bottom dock** (thumb zone, under 15% of viewport height): exactly two buttons.
  - **Scan price** (primary, shelf-tag yellow fill, ink text, 56px tall, full width minus a narrow secondary).
  - **Type price** (secondary, outlined, 56px tall).
- **Finish trip**: a plain text button at the end of the receipt list (and visible when the list is empty). It is a low-frequency action, so it does not compete with Scan in the dock.
- **Undo**: after add, edit, or delete, a slim bar above the dock shows "Item added · Undo" for 6 seconds. Single-level undo.
- **Over budget**: the hero turns negative (`-4.20`), switches to the over-budget color, and shows the words "Over budget" under the label. No modal, no sound.

### Scan flow

1. Tap **Scan price**. A full-screen rear-camera view opens with a horizontal tag-sized framing window, one large shutter button, and a "Type instead" link.
2. On shutter, crop to the framing window (account for `object-fit: cover` when mapping the reticle to video pixels), convert to grayscale, boost contrast, and run OCR in a Web Worker. Show "Reading price…" with a cancel option so the user is never stuck.
3. The Add sheet opens with:
   - the top-ranked price, editable, numeric keypad;
   - other detected numbers as tappable chips (for unit price vs shelf price);
   - optional **Item name** (text);
   - quantity stepper, default 1, minimum 1, with a live line total.
4. **Add to cart** closes the sheet, slides the row in, counts the hero down.
5. If nothing is detected: "No price found. Type it below." with the keypad already open. If the camera is denied or missing: a one-line explanation and straight to manual entry. Never fails silently, never blocks the app.

### Edit / delete

Tap a row to reopen the same sheet prefilled, with **Save changes** and **Remove item**.

### Finish trip

A confirmation shows budget, spent, difference, and item count. On confirm, the trip is saved to history and the app returns to Start. Active trips survive app close, reload, and browser kill.

### Copy rules

Short and plain: "Left to spend", "Add to cart", "No price found". No exclamation marks, no marketing phrases, no emoji. Empty list: "Scan a price tag or type a price to begin."

---

## 3. Visual Design

### Direction: shelf label

The app should feel like a supermarket shelf tag: stark, high-contrast, big numbers, one loud highlight color. Real thermal paper is cool white or grey, not cream, so the "receipt" idea is carried by layout (dashed rules, monospaced right-aligned totals), not by tinted paper.

### Palette

| Token | Light | Dark | Use |
| :--- | :--- | :--- | :--- |
| `--background` | `#F3F3EE` | `#131311` | Main canvas |
| `--surface` | `#E9E9E2` | `#1D1D1A` | Sheets, inputs |
| `--border` | `#CFCFC5` | `#33332E` | Dashed and solid rules |
| `--foreground` | `#151515` | `#F2F2EC` | Numbers, headings |
| `--muted` | `#55554D` | `#A5A59B` | Labels, metadata |
| `--accent` | `#FFD60A` | `#FFD60A` | Primary button fill only |
| `--on-accent` | `#151515` | `#151515` | Text on accent |
| `--safe` | `#17653F` | `#4CB886` | Under-budget state |
| `--over` | `#B3261E` | `#FF7A6E` | Over-budget state |

Contrast (calculated): foreground on background 16.4:1 light and 16.6:1 dark; muted on background 6.8:1 and 7.5:1; safe 6.4:1 and 7.5:1; over-budget 5.9:1 and 7.3:1; ink on accent 12.9:1. All pass WCAG AA.

Rules that make this work:
- The yellow accent has only 1.27:1 contrast against light paper, so it is **never used as text, icon, or thin line on the light theme**. It is a filled button with ink text only.
- Focus rings use the foreground ink color with a 2px offset, not yellow.
- Over-budget is always conveyed with the words "Over budget" and the minus sign, not color alone.
- Follow the system light/dark setting. No manual toggle.

### Typography (bundled, subset to Latin, woff2, only weights used)

- **Numbers and receipt tape**: a monospaced face with real tabular figures. The first draft's IBM Plex Mono + DM Sans pairing is one of the most common AI-generated combinations. Pick something less default, for example **Spline Sans Mono** for numerals and **Hanken Grotesk** (or Instrument Sans) for UI text, and compare both pairings on-device before locking. Whatever is chosen, set `font-variant-numeric: tabular-nums`.
- Hero size: `clamp(3.5rem, 11vw, 4.75rem)`.
- Icons: Lucide at one stroke width (1.75), functional only (camera, minus, plus, undo, trash). Few icons overall: text labels carry most actions.

### Layout and shape

- Mobile only, single column, portrait. On wide screens, center the same column at a max width; do not design a separate desktop layout.
- Rows with dashed dividers, no nested boxes, no drop shadows, no thick colored left borders, no gradients.
- Spacing scale: 4, 8, 12, 16, 24, 40. Primary buttons 56px, every other touch target at least 48px.
- Bottom sheets have a square top edge or a small fixed radius (6px). Avoid pill-shaped everything.
- Safe-area insets respected so the dock clears gesture bars.

### Motion (functional only, 200ms max, honors `prefers-reduced-motion`)

- Hero number interpolates to the new value over about 180ms.
- New row slides in (transform and opacity only).
- Sheet slides up with a dark scrim.
- Nothing loops, bounces, or decorates.

### Final design check

Before shipping, review each screen and remove any element that does not help the user decide or act. Check legibility outdoors-bright on a real phone at arm's length, one-handed.

---

## 4. Technical Plan

### Stack

React, TypeScript, Vite, Tailwind v4, `vite-plugin-pwa` (Workbox), `tesseract.js`, IndexedDB via `idb-keyval`, `@fontsource` fonts.

### Making "offline" real

- **Bundle everything**: Tesseract worker script, WASM core, and the English language data (`eng.traineddata`, using the small "fast" variant) are placed in `public/` and referenced through `workerPath`, `corePath`, and `langPath`. No CDN URLs anywhere.
- **Precache everything**: Workbox's default per-file cache limit is about 2 MB, and the WASM core and language data exceed that. Raise `maximumFileSizeToCacheInBytes` and include `wasm` and `traineddata` in `globPatterns`. Expect a first-load download of roughly 10 to 15 MB; show a one-time "Getting ready for offline use" indicator and a clear "Ready offline" state when precaching completes.
- **Enforce no network**: add a Content-Security-Policy with `connect-src 'self'` and no third-party scripts, analytics, or fonts. This is the web equivalent of omitting the Android INTERNET permission.
- **Honest limitation**: the very first visit needs a connection to install and cache the app. State this in Settings/README rather than claiming "never needs internet".
- **Updates**: use prompt-style service worker updates applied on next launch, never a forced reload during an active trip.

### Persistence

- Store the active trip, history, and preferences in IndexedDB, written on every change, with a `schemaVersion` field and a migration stub.
- Call `navigator.storage.persist()` after the first trip starts. Without it, iOS Safari can evict site data for sites unused for about a week, and `localStorage` is the more fragile option. (The original draft used `localStorage`; IndexedDB replaces it.)

### Money

- Integer minor units everywhere. Currency exponent from `Intl.NumberFormat(...).resolvedOptions()` so JPY (0 decimals) and others work.
- Line total = `unitPriceMinor × quantity`. Never use floats.
- **Currency detection**: the browser locale gives a region, not a currency. Keep a small region-to-currency map for the common set (USD, PHP, EUR, GBP, JPY, CAD, AUD, SGD and similar), default to USD, and let the user change it on the Start screen.

### OCR pipeline

1. Capture at `ideal` 1920px width from the rear camera.
2. Crop to the reticle, grayscale, contrast stretch or adaptive threshold on an offscreen canvas.
3. Tesseract with a digit and currency-symbol whitelist, and a sparse-text page segmentation mode. Lazy-load the worker when the scanner first opens and keep it warm afterward.
4. Hand the raw text to the price parser.

### Price parser

- Formats: `45`, `45.00`, `P45.50`, `₱45.50`, `$4.99`, `€12,50`, `1,250.00`, `4,99`.
- Disambiguate `,` and `.` by position and digit count (for example, `1,250` is a thousands separator, `4,99` is a decimal).
- Rank candidates by size of the text region, presence of a currency symbol, and two-decimal formatting.
- Down-rank obvious non-prices: long digit runs (barcodes), numbers adjacent to `g`, `kg`, `ml`, `L`, `%`, and "per" unit prices when a larger shelf price exists.
- Output: ordered list of minor-unit candidates. Empty list triggers the manual path.
- Write unit tests for the parser with real samples before building the UI around it.

### Data model

- **ActiveTrip**: `{ id, startedAt, currencyCode, budgetMinor, items: CartItem[] }`
- **CartItem**: `{ id, name, unitPriceMinor, quantity, createdAt, source: 'scan' | 'manual' }`
- **CompletedTrip**: `{ id, completedAt, currencyCode, budgetMinor, totalSpentMinor, itemCount, items }`
- **Preferences**: `{ currencyCode }`
- **Undo snapshot**: previous `items` array and a label for the last action (add, edit, delete), held in memory and persisted so a reload does not lose it.
- Derived, never stored: `remainingMinor = budgetMinor - Σ(unitPriceMinor × quantity)`.

### Architecture

```text
PWA shell: Workbox precache + manifest + bundled fonts + CSP (connect-src 'self')
        │
Store (IndexedDB): ActiveTrip · History · Preferences
Money engine (integer) · Price parser
        │
 ┌──────┴───────────────┬───────────────────┐
 Start screen      Shopping screen       History screen
 (budget, currency)  hero · receipt ·     (list, detail, delete)
                     undo bar · dock
                          │
              ┌───────────┴────────────┐
        Camera scanner  ───────▶  Add / Edit sheet
        (getUserMedia,   parsed   (price, chips, name,
         crop, OCR worker) prices  quantity, remove)
```

### Camera notes

- `getUserMedia` requires HTTPS (or localhost). Host over HTTPS.
- Request `facingMode: 'environment'`. Stop all tracks when the scanner closes so the camera light turns off.
- Handle `NotAllowedError`, `NotFoundError`, and `OverconstrainedError` separately with plain-language messages.

---

## 5. Build Order

1. Money engine and price parser, with unit tests.
2. Store and persistence (create trip, add/edit/delete, undo, finish, history), no UI polish.
3. Start, Shopping, and Add/Edit sheet with manual entry only. The app is fully usable at this point.
4. Visual design pass: fonts, palette, receipt rows, motion.
5. Camera and OCR, with the candidate picker and all fallbacks.
6. PWA precaching, CSP, offline verification.
7. Real-device testing on a mid-range Android phone.

---

## 6. Acceptance Checklist

**Offline**
- [ ] After first load, airplane mode: app launches, a trip can be started, a scan completes, and items can be edited.
- [ ] DevTools Network panel shows zero external requests during a full trip.
- [ ] Lighthouse PWA/installable check passes.

**Correctness**
- [ ] `0.10 + 0.20` style cases and 50 repeated adds/edits/undos produce exact totals.
- [ ] JPY (no decimals) and USD (two decimals) both display correctly.
- [ ] Killing the browser mid-trip and reopening restores the trip and the undo option.

**OCR (test on 20 or more real shelf tags)**
- [ ] Includes crossed-out old prices, promo stickers, per-kg and per-100g prices, glare, and a slight angle.
- [ ] Record the percentage where the correct price is the top candidate, and the percentage where it appears among the chips. Target: correct price present in the candidates for most clean tags. Treat the result as a measured number, not an assumption.
- [ ] Median time from shutter to sheet is measured on the target phone.

**Design**
- [ ] No two adjacent semantic colors look alike (accent vs over-budget).
- [ ] Remaining budget readable at arm's length in direct light.
- [ ] Every primary action reachable with the thumb of the hand holding the phone.
- [ ] Screens contain no element that does not help the user decide or act.

---

## 7. Known Limitations (to state in the README)

- Tesseract is a general OCR engine, not a price-tag reader. Accuracy drops with glare, tilt, small print, and stylized fonts, which is why the confirm step and candidate chips are part of the core flow.
- Per-kg and per-weight items: the scanned price is per unit of weight, and the app does not weigh produce. The user adjusts price or quantity manually.
- Taxes, discounts, and promotions are not modeled.
- First visit needs a connection to install and cache the app.
- iOS Safari can clear site data for web apps that go unused for long periods unless the app is installed to the home screen.
