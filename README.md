# Cart Budget

Cart Budget is an offline-first Progressive Web App for grocery shopping: set a spending limit, snap a shelf price tag with on-device browser OCR, confirm the price and quantity, and watch the remaining budget update immediately. No account, cloud sync, analytics, or ads.

## Build and Test

```bash
npm install
npx tsx --test src/lib/__tests__/moneyAndParser.test.ts
npm run lint
npm run build
```

Run locally in development:

```bash
npm run dev
```

## Verifying Offline Operation

1. **First visit (connection required once)**: Open the built app over HTTPS (or `localhost`) and wait until the Start screen footer reads **Ready offline**. Workbox precaches the app shell, bundled Latin web fonts, Tesseract Web Worker (`public/tesseract/worker.min.js`), WASM core (`public/tesseract/tesseract-core-lstm.wasm.js`), and fast English model (`public/tesseract/eng.traineddata.gz`) — roughly 6 MB total.
2. **Airplane mode test**: Turn on Airplane Mode (or enable **Offline** in DevTools Network panel), reload the page, start a trip, scan a price tag or enter items manually, edit/undo items, and reload again. The active trip and undo snapshot persist in IndexedDB.
3. **Zero external network requests**: Open DevTools → **Network** and complete a full trip (including scanning). Zero third-party domains are contacted. A Content-Security-Policy meta tag (`connect-src 'self' data: blob:`) blocks external network fetches.
4. **Update safety**: Service worker updates use `registerType: 'prompt'` so updates never force-reload the page during an active shopping trip.

## Design Decisions

- **Aesthetic**: Supermarket shelf-label — stark, high-contrast cool thermal paper with dashed receipt dividers and a single shelf-tag yellow fill reserved strictly for the primary action button. Follows the system light/dark setting (`prefers-color-scheme`).
- **Typography**: Bundled locally (Latin woff2 only) — **Spline Sans Mono** (500, 600, 700, `tabular-nums`) for the hero balance and receipt figures; **Hanken Grotesk** (400, 500, 600) for UI labels and copy.
- **Palette**:
  - Light: background `#F3F3EE`, surface `#E9E9E2`, border `#CFCFC5`, foreground `#151515`, muted `#55554D`, accent `#FFD60A` (`#151515` ink only), safe `#17653F`, over-budget `#B3261E`.
  - Dark: background `#131311`, surface `#1D1D1A`, border `#33332E`, foreground `#F2F2EC`, muted `#A5A59B`, accent `#FFD60A` (`#151515` ink only), safe `#4CB886`, over-budget `#FF7A6E`.
- **Spacing & Ergonomics**: 4, 8, 12, 16, 24, 40px spacing scale; 56px primary thumb-zone dock buttons; minimum 48px touch targets throughout; single-column portrait layout.

## Known Limitations

- **OCR accuracy**: Tesseract is a general-purpose OCR engine rather than a dedicated shelf-tag reader. Glare, steep angles, tiny fonts, or stylized promo stickers can reduce accuracy, which is why the confirm sheet and tappable candidate chips are part of the core flow.
- **Weighted produce**: Per-kg or per-lb shelf tags display a unit rate rather than a weighed total; adjust the price or quantity manually.
- **Taxes and promotions**: Sales tax, multi-buy promos, and store discounts are intentionally out of scope.
- **Initial download**: The very first visit requires an internet connection to install and cache the app and local OCR assets.
- **iOS Safari storage**: Safari can evict IndexedDB storage for unused web apps after extended inactivity unless the app is added to the home screen (Cart Budget also calls `navigator.storage.persist()` once a trip begins).
