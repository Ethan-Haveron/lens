# Lens

A calm, floating on-page SEO inspector for designers and content writers.

Built with zero build tools, strict design system tokens (Zinc neutrals + concentric radii), Shadow DOM isolation, and minimal Chrome permissions.

---

## Features

- **Floating, Draggable Overlay** — Stays out of your way while you scroll and inspect live pages. Defaults to **Dark mode** with full Light mode parity (saved automatically).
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
├── manifest.json   # Manifest V3 config (activeTab, scripting, storage, downloads)
├── icons/          # Extension and toolbar icons (16/32/48/128 px)
├── background.js   # Toolbar toggle, stylesheet delivery & image downloads
├── techrules.js    # Bundled technology fingerprints (local, no network)
├── extractor.js    # On-demand DOM extractor for metadata, headings, media & links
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

All styling in `overlay.css` is driven by CSS custom properties scoped to `:host` inside the Shadow DOM:

- **Color Scale:** Zinc neutral ramp (`--zinc-0` to `--zinc-950`) mapped to semantic surface, border, text, and status tokens (`--status-ok-*`, `--status-warn-*`, `--status-err-*`).
- **Typography:** 4-step scale (`--text-2xs` at `10px` through `--text-md` at `15px`) using native system UI fonts and tabular monospace numbers.
- **Spacing:** Strict 4px grid (`--space-1` through `--space-6`).
- **Radii:** Concentric geometry (`--radius-panel: 16px`, `--radius-card: 10px`, `--radius-control: 6px`, `--radius-badge: 4px`).
- **Components:** Buttons and badges use a base class plus modifiers (`lens-btn lens-btn--quiet lens-btn--compact`, `lens-badge lens-badge--warn`), so shared structure lives in one rule.

### Class conventions

- `lens-*` — shell and shared components that can appear on any surface.
- `serp-*`, `social-*`, `tech-*` — feature-scoped components.
- `is-*` — runtime state toggled by JS (`is-active`, `is-editing`, `is-hidden`).
- `--*` — static variant or tone (`lens-btn--quiet`, `lens-badge--warn`).
- Tone always uses `--ok`, `--warn`, `--err`, or `--idle` and reads the `--status-*` tokens. `is-*` never carries tone.

---

## Permissions & Privacy

Lens uses only `activeTab`, `scripting`, `storage`, and `downloads`.

- Nothing runs in the background on pages you haven't clicked to inspect.
- Zero analytics, zero external API calls, and zero tracking.
- Tech Stack detection runs entirely in the page: it matches the bundled `techrules.js` fingerprints against the DOM, asset URLs, cookies, and the page's own same-origin `HEAD` response headers. It never contacts a third-party service, so hosting/IP/ASN lookup is intentionally out of scope.
- `storage` is used solely to remember your Dark/Light theme preference.
- `downloads` is used only when you click the download button on an image audit row; Lens never reads your download history.
