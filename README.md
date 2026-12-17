# Lens

A calm, floating on-page SEO inspector for designers and content writers.

Built with zero build tools, strict design system tokens (dark neutral surfaces, one blue accent, concentric radii), Shadow DOM isolation, and minimal Chrome permissions.

---

## Features

- **Floating, Draggable Overlay** — Stays out of your way while you scroll and inspect live pages in a calm **dark** theme.
- **Overview** — Live Google SERP preview with Title and Meta Description length meters, word count, estimated reading time, a WCAG AA text-contrast audit (click a failing style to highlight every place it appears), canonical status (`Self` / `Different URL` / `Missing`), robots directive, quick links to `robots.txt` and `sitemap.xml`, and expandable JSON-LD schema chips.
- **Outline** — Indented H1–H6 hierarchy with warnings for missing/multiple H1s and skipped heading levels. Click any heading to scroll to and flash it on the page, or copy the full outline as Markdown. Toggle **Tags** to show an `H1`–`H6` pill beside each heading on the live page; badges sit in the margin and never affect the page's layout.
- **Social** — Rendered Open Graph link-share card with actual loaded image dimensions (flags images under `1200×630`) and metadata fallback notices.
- **Images** — Filterable thumbnail audit (`All` / `Missing Alt`) showing inline alt text and dimensions. Click any row to locate the image on the page, or export to CSV.
- **Links** — Filter by `All`, `Internal`, `External`, or `Nofollow`, flag vague anchor text (`click here`, `read more`, etc.), toggle on-page link highlights, and export to CSV.
- **Tech Stack** — Local, Wappalyzer-style detection of CMS/Ecommerce, CDN & server, analytics/tag managers, JavaScript libraries, and the WordPress ecosystem (plugins + theme). Grouped monogram chips with versions when confidently detectable, plus CSV export.

---

## Keyboard Shortcuts

When Lens is open (and your cursor isn't inside an input field):

| Key | Action |
| :--- | :--- |
| `1` – `5` | Switch between Overview, Outline, Social, Images, and Links |
| `Esc` | Dismiss Lens |

---

## Project Structure

lens-extension/
├── manifest.json   # Manifest V3 config (activeTab, scripting, downloads)
├── icons/          # Extension and toolbar icons (16/32/48/128 px)
├── background.js   # Toolbar toggle, stylesheet delivery & image downloads
├── techrules.js    # Bundled technology fingerprints (local, no network)
├── extractor.js    # On-demand DOM extractor for metadata, headings, media & links
├── tokens.css      # Shared design tokens (colour, type, spacing, motion, controls)
├── DESIGN.md       # Full design-system reference (principles, tokens, components)
├── overlay.css     # Token-driven design system stylesheet (Shadow DOM isolated)
├── overlay.js      # Shadow DOM UI, drag controller, exports & micro-interactions
└── README.md

---

## Installation (Chrome / Chromium)

1. Put all extension files into a single folder (e.g., `lens-extension`).
2. Open `chrome://extensions` in Chrome.
3. Enable **Developer mode** in the top-right corner.
4. Click **Load unpacked** and select your `lens-extension` folder.
5. Pin **Lens** to your browser toolbar and click the icon on any webpage.

> Note: Chrome restricts extensions from running on internal pages like `chrome://` URLs and the Chrome Web Store.

---

## Design System Architecture

All visual values live in `tokens.css` as CSS custom properties scoped to `:root` / `:host`; `overlay.css` only consumes semantic tokens:

- **Surfaces & text:** Base `#161616`, raised `#202020`, hover `#2A2A2A`; primary text `#EDEDED`, secondary `#A1A1A1`; lines are white at 8%.
- **Accent & status:** One blue accent (`#5AA2F0`) for focus rings, page highlights, selected states, and `ok` marks. Status tones stay inside the palette: blue for ok, neutral for warn, high-contrast inverse for err.
- **Typography:** 6-step scale (`12 / 13 / 15 / 17 / 20 / 28`) at weights `400 / 500 / 600`. Geist is used in the design file; the build uses the native system stack with tabular monospace numbers.
- **Spacing & radii:** Spacing runs `4 / 8 / 12 / 16 / 24 / 32` plus a 2px hairline for compact controls; corners are compact and squared off: `6 / 12 / 16 / pill` (control & badge, card, panel, dots & tracks).
- **Controls:** Primary controls are 40–48px high; compact controls (tabs and SERP device toggle) are tightened further. Focus is a 2px `#5AA2F0` ring. The Rescan badge sits in a 44px-high hit area.
- **Page highlight:** 2px `#5AA2F0` outline with a dark outer ring and a ~38% blue fill, mirrored as page-level tokens in `overlay.js`.
- **Motion:** Press `120ms`, state change `200ms`, fade/rise `300ms`, height reveal `320ms`; reduced-motion preferences collapse these to instant.
- **Components:** Buttons and badges use a base class plus modifiers (`lens-btn lens-btn--quiet lens-btn--compact`, `lens-badge lens-badge--warn`), so shared structure lives in one rule.

### Class conventions

- `lens-*` — shell and shared components that can appear on any surface.
- `serp-*`, `social-*`, `tech-*` — feature-scoped components.
- `is-*` — runtime state toggled by JS (`is-active`, `is-editing`, `is-hidden`).
- `--*` — static variant or tone (`lens-btn--quiet`, `lens-badge--warn`).
- Tone always uses `--ok`, `--warn`, `--err`, or `--idle` and reads the `--status-*` tokens. `is-*` never carries tone.

---

## Permissions & Privacy

Lens uses only `activeTab`, `scripting`, and `downloads`.

- Nothing runs in the background on pages you haven't clicked to inspect.
- Zero analytics, zero external API calls, and zero tracking.
- Tech Stack detection runs entirely in the page: it matches the bundled `techrules.js` fingerprints against the DOM, asset URLs, cookies, and the page's own same-origin `HEAD` response headers. It never contacts a third-party service, so hosting/IP/ASN lookup is intentionally out of scope.
- `downloads` is used only when you click the download button on an image audit row; Lens never reads your download history.
