# Lens Design System

A compact, dark, tool-like visual system for the Lens Chrome extension. It is intentionally restrained: neutral surfaces, one blue accent, a small type scale, squared-off corners, and short motion.

Every visual value in `overlay.css` resolves from the tokens in `tokens.css`. Do not introduce raw colours, radii, spacing, or durations in component styles.

---

## 1. Principles

- **Dark neutral base** — surfaces are near-black neutrals with a single blue accent.
- **One accent** — `#5AA2F0` is used for focus, highlights, selected states, and "ok" marks.
- **Compact density** — the panel is information-dense; type and spacing are tightened from the original spec.
- **Squared-off geometry** — corners are soft but compact; only dots, tracks, and status pills use a full pill radius.
- **Status inside the palette** — no red/green/yellow. Status is expressed with blue (ok), neutral (warn), and inverse high-contrast (err).
- **Tokenized everything** — colour, type, spacing, radii, sizes, shadows, blur, opacity, and motion all live in `tokens.css`.

---

## 2. Colour

### Palette

| Token | Value | Role |
| --- | --- | --- |
| `--color-base` | `#161616` | Base / panel / inset surface |
| `--color-raised` | `#202020` | Raised cards, chips, inputs |
| `--color-hover` | `#2A2A2A` | Hover / active surface |
| `--color-text` | `#EDEDED` | Primary text |
| `--color-text-secondary` | `#A1A1A1` | Secondary / meta text |
| `--color-line` | `rgba(255, 255, 255, 0.08)` | Borders and dividers |
| `--color-focus` | `#5AA2F0` | Accent, focus ring, highlights |
| `--color-highlight-fill` | `rgba(90, 162, 240, 0.38)` | Page highlight fill |
| `--color-highlight-ring` | `rgba(0, 0, 0, 0.72)` | Dark outer ring around page highlights |

### Semantic surfaces

| Token | Resolves to |
| --- | --- |
| `--surface-base` | `--color-base` |
| `--surface-raised` | `--color-raised` |
| `--surface-hover` | `--color-hover` |
| `--surface-panel` | `--surface-base` |
| `--surface-card` | `--surface-raised` |
| `--surface-inset` | `--surface-base` |
| `--surface-active` | `--surface-hover` |
| `--surface-scrim` | `rgba(22, 22, 22, 0.82)` (overlay controls on media) |

### Semantic text, lines, accent

| Token | Resolves to |
| --- | --- |
| `--line` | `--color-line` |
| `--border-subtle` / `--border-default` / `--border-strong` | `--line` |
| `--text-primary` | `--color-text` |
| `--text-secondary` | `--color-text-secondary` |
| `--text-muted` | `--color-text-secondary` |
| `--accent` | `--color-focus` |
| `--accent-fg` | `--surface-base` (dark text on blue) |

### Status tones

Status tones stay inside the palette. `*-bg`, `*-fg`, and `*-border` style pills and badges; `*-mark` drives bars, gauges, and dots.

| Tone | Background | Foreground | Mark | Border |
| --- | --- | --- | --- | --- |
| **ok** | `--surface-raised` | `--accent` | `--accent` | `--line` |
| **warn** | `--surface-hover` | `--text-primary` | `--text-secondary` | `--line` |
| **err** | `--text-primary` | `--surface-base` | `--text-primary` | `transparent` |
| **idle** | `transparent` | `--text-secondary` | — | `--line` |

### SERP preview

| Token | Resolves to |
| --- | --- |
| `--serp-title` | `--accent` |
| `--serp-url` | `--text-secondary` |
| `--serp-cut-bg` | `--highlight-fill` |
| `--serp-cut-fg` | `--text-primary` |

### Focus & highlight

| Token | Value |
| --- | --- |
| `--focus-ring` | `--color-focus` (`#5AA2F0`) |
| `--focus-width` | `2px` |
| `--focus-offset` | `2px` |
| `--highlight` | `--color-focus` |
| `--highlight-width` | `2px` |
| `--highlight-ring` | `--color-highlight-ring` |
| `--highlight-fill` | `--color-highlight-fill` |

---

## 3. Typography

### Families

| Token | Value |
| --- | --- |
| `--font-sans` | `-apple-system, BlinkMacSystemFont, "SF Pro Text", "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif` |
| `--font-mono` | `ui-monospace, "SF Mono", Menlo, Consolas, "Liberation Mono", monospace` |

Geist is the design-file typeface; the build uses the native system stack (zero network requests, zero build step). Numeric UI values use `--font-mono` with `font-variant-numeric: tabular-nums`.

### Weights

| Token | Value | Use |
| --- | --- | --- |
| `--font-weight-regular` | `400` | Body copy, descriptions |
| `--font-weight-medium` | `500` | Tabs, buttons, labels, SERP title |
| `--font-weight-semibold` | `600` | Card titles, values, badges, active tab |

### Size scale

| Token | Size | Current usage |
| --- | --- | --- |
| `--text-xs` | `12px` | Micro labels, pills, badges, tabs, meta rows, code, footnotes |
| `--text-sm` | `13px` | Panel base body, buttons, card titles, descriptions, CWV values, H1 rows |
| `--text-md` | `15px` | Stat values, SERP draft title, social card title |
| `--text-lg` | `17px` | Reserved for larger display headings |
| `--text-xl` | `20px` | Reserved for display headings |
| `--text-2xl` | `28px` | Reserved for hero/display numerals |

The panel currently stays within `12–15px`; `17 / 20 / 28` remain in the scale for larger moments without introducing off-scale values.

### Line height & tracking

| Token | Value |
| --- | --- |
| `--leading-none` | `1` |
| `--leading-tight` | `1.25` |
| `--leading-normal` | `1.5` |
| `--tracking-tight` | `-0.02em` |
| `--tracking-wide` | `0.04em` |

---

## 4. Spacing

| Token | Value | Typical use |
| --- | --- | --- |
| `--space-0-5` | `2px` | Hairline inset (compact toggle, icon gaps) |
| `--space-1` | `4px` | Tight inline gaps, list item gaps |
| `--space-2` | `8px` | Default gap, compact padding |
| `--space-3` | `12px` | Card padding, body horizontal inset, section gap |
| `--space-4` | `16px` | Control horizontal padding, larger gaps |
| `--space-6` | `24px` | Large gaps, tab/pill height |
| `--space-8` | `32px` | Max spacing, icon/touch sizing, rescan badge height |

---

## 5. Corners

Compact, squared-off concentric geometry.

| Token | Value | Alias / use |
| --- | --- | --- |
| `--radius-sm` | `6px` | Primitive control/badge radius |
| `--radius-md` | `12px` | Primitive card radius |
| `--radius-lg` | `16px` | Primitive panel radius |
| `--radius-pill` | `9999px` | Circles, dots, meter/contrast tracks, status pills |
| `--radius-control` | `--radius-sm` (`6px`) | Buttons, inputs, tab buttons, device toggle, tiles, rows |
| `--radius-card` | `--radius-md` (`12px`) | Cards, tab shell, social/image/link cards |
| `--radius-panel` | `--radius-lg` (`16px`) | Floating panel host |
| `--radius-badge` | `--radius-sm` (`6px`) | Badges and page tags |

Only genuinely round elements (status dots, progress bars, scrollbar thumb, pill-shaped status lozenges) use `--radius-pill`.

---

## 6. Stroke, elevation & blur

| Token | Value |
| --- | --- |
| `--stroke-width` | `1px` |
| `--shadow-color` | `rgba(0, 0, 0, 0.44)` |
| `--shadow-color-soft` | `rgba(0, 0, 0, 0.28)` |
| `--shadow-panel` | `0 0 0 1px var(--line), 0 24px 64px var(--shadow-color), 0 4px 16px var(--shadow-color-soft)` |
| `--shadow-pill` | `0 0 0 1px var(--line)` |
| `--shadow-tag` | `0 4px 8px var(--shadow-color-soft)` |
| `--blur-sm` | `8px` |
| `--blur-md` | `12px` |

Opacity tokens:

| Token | Value | Use |
| --- | --- | --- |
| `--opacity-subtle` | `0.4` | Idle vital dots |
| `--opacity-muted` | `0.55` | "Possible" tech chips |
| `--opacity-placeholder` | `0.72` | Input placeholders |

---

## 7. Controls & component dimensions

| Token | Value | Notes |
| --- | --- | --- |
| `--control-height-sm` | `40px` | Standard button, contrast/heading row |
| `--control-height-md` | `44px` | Roomy button variant |
| `--control-height-lg` | `48px` | Reserved large control |
| `--control-hit-rescan` | `44px` | Rescan button hit area |
| `--control-icon-size` | `40px` | Legacy icon button |
| `--control-padding-x` | `--space-4` (`16px`) | Default button horizontal padding |
| `--control-padding-x-compact` | `--space-3` (`12px`) | Compact button horizontal padding |
| `--panel-width` | `420px` | Floating panel width |
| `--scrollbar-size` | `--space-2` (`8px`) | Custom scrollbar width |
| `--thumb-size` | `48px` | Image audit thumbnail |
| `--gauge-width` | `76px` | Readability gauge box width |
| `--gauge-height` | `44px` | Readability gauge box height |
| `--gauge-stroke` | `6px` | Readability gauge arc stroke |
| `--json-max-height` | `--space-8 * 5` (`160px`) | JSON-LD viewer max height |

Compact overrides (intentional deviations for density):

- **Header**: 44px tall (matches Rescan hit area), no vertical padding.
- **Tabs**: 24px-high tab buttons inside a compact shell (`padding: 4px`).
- **Status pills / badges**: 24px minimum height.
- **Rescan badge**: visible 32px-high badge inside the 44px hit area.
- **SERP device toggle**: 20×18px icon buttons inside a 2px-inset shell (less than half the original 40px size).
- **Contrast rows**: 40px minimum height; swatches 28px.
- **Image thumbnails**: 48px.

---

## 8. Motion

| Token | Value | Use |
| --- | --- | --- |
| `--ease-out` | `cubic-bezier(0.2, 0.8, 0.2, 1)` | Default easing |
| `--duration-press` | `120ms` | Press scale/feedback |
| `--duration-change` | `200ms` | Hover, background, colour, tab indicator |
| `--duration-fade-rise` | `300ms` | Panel/tab mount fade + rise |
| `--duration-height` | `320ms` | Expand/collapse height reveal, gauge sweep |
| `--duration-instant` | `0.01ms` | `prefers-reduced-motion` override |

Keyframes in `overlay.css`:

- `lensFadeRise` — opacity `0 → 1` with `translate3d(0, 8px, 0) → 0`, `300ms`.
- `lensHeightReveal` — height `0 → auto` + fade, `320ms`, used for JSON box and SERP cut preview.
- Core Web Vitals detail uses a CSS grid-row `1fr ↔ 0fr` transition at `320ms` plus opacity/translate at `200ms`.
- Under `prefers-reduced-motion: reduce`, animations and transitions collapse to `--duration-instant`.

---

## 9. Page-level highlight tokens

Host-page styles are injected outside the Shadow DOM by `overlay.js`, so they cannot inherit shadow tokens. They mirror the highlight tokens locally on `:root`:

| Property | Value |
| --- | --- |
| `--lens-highlight` | `#5AA2F0` |
| `--lens-highlight-width` | `2px` |
| `--lens-highlight-fill` | `rgba(90, 162, 240, 0.38)` |
| `--lens-highlight-ring` | `rgba(0, 0, 0, 0.72)` |
| `--lens-highlight-ring-width` | `6px` |
| `--lens-highlight-radius` | `6px` |
| `--lens-highlight-duration` | `320ms` |
| `--lens-highlight-ease` | `cubic-bezier(0.2, 0.8, 0.2, 1)` |

Applied to `.lens-page-flash` and link-highlight classes: blue 2px outline, dark 6px outer ring, ~38% blue fill, 6px radius.

---

## 10. Component conventions

- **Floating shell** — `#lens-root`: fixed, 420px wide, 16px radius, 1px hairline + layered shadow, 13px base text. Hidden state fades/translates with 300ms ease-out.
- **Header** — drag handle; domain on the left, actions on the right (status pill, copy, Rescan, close). Rescan uses `.lens-rescan` (44px hit area) wrapping `.lens-rescan-badge` (32px visible tag, 6px radius).
- **Tabs** — segmented grid with sliding `.lens-tab-indicator` (200ms transform). Active tab is semibold.
- **Cards** — `.lens-card`: raised surface, 1px line, 12px radius, 12px padding. `.lens-card--tight` halves padding to 8px.
- **Buttons** — `.lens-btn` plus modifiers: `--quiet`, `--compact`, `--roomy`, `--block`, `--spaced`, `--primary`; states via `.is-active` and `.is-dirty`. 40px standard, 44px roomy, 6px radius.
- **Badges** — `.lens-badge` plus `--key`, `--outline`, `--uppercase`, `--accent`, `--ok`, `--warn`, `--err`. 24px min height, 6px radius.
- **Pills** — `.lens-pill` with tone variants and `.lens-pill-dot`; true pill radius.
- **Inputs** — `.serp-editable` inline draft editors; focus-within uses an inset 2px blue ring.
- **Focus** — every button, link, and `[tabindex]` gets a 2px `#5AA2F0` outline with 2px offset via `:focus-visible`.
- **Rows / lists** — 8px gaps, 6px control radii, hover `--surface-hover`, press scale `0.97–0.99` at 120ms.

---

## 11. Full token reference (`tokens.css`)

```css
:root,
:host {
  /* Typography */
  --font-sans: -apple-system, BlinkMacSystemFont, "SF Pro Text", "Segoe UI",
    Roboto, "Helvetica Neue", Arial, sans-serif;
  --font-mono: ui-monospace, "SF Mono", Menlo, Consolas, "Liberation Mono",
    monospace;

  --font-weight-regular: 400;
  --font-weight-medium: 500;
  --font-weight-semibold: 600;

  --text-xs: 12px;
  --text-sm: 13px;
  --text-md: 15px;
  --text-lg: 17px;
  --text-xl: 20px;
  --text-2xl: 28px;

  --leading-none: 1;
  --leading-tight: 1.25;
  --leading-normal: 1.5;

  --tracking-tight: -0.02em;
  --tracking-wide: 0.04em;

  /* Spacing */
  --space-0-5: 2px;
  --space-1: 4px;
  --space-2: 8px;
  --space-3: 12px;
  --space-4: 16px;
  --space-6: 24px;
  --space-8: 32px;

  /* Corners */
  --radius-sm: 6px;
  --radius-md: 12px;
  --radius-lg: 16px;
  --radius-pill: 9999px;

  --radius-control: var(--radius-sm);
  --radius-card: var(--radius-md);
  --radius-panel: var(--radius-lg);
  --radius-badge: var(--radius-sm);

  /* Palette */
  --color-base: #161616;
  --color-raised: #202020;
  --color-hover: #2a2a2a;
  --color-text: #ededed;
  --color-text-secondary: #a1a1a1;
  --color-line: rgba(255, 255, 255, 0.08);
  --color-focus: #5aa2f0;
  --color-highlight-fill: rgba(90, 162, 240, 0.38);
  --color-highlight-ring: rgba(0, 0, 0, 0.72);

  /* Semantic surfaces, text & lines */
  --surface-base: var(--color-base);
  --surface-raised: var(--color-raised);
  --surface-hover: var(--color-hover);

  --surface-panel: var(--surface-base);
  --surface-card: var(--surface-raised);
  --surface-inset: var(--surface-base);
  --surface-active: var(--surface-hover);
  --surface-scrim: rgba(22, 22, 22, 0.82);

  --line: var(--color-line);
  --border-subtle: var(--line);
  --border-default: var(--line);
  --border-strong: var(--line);

  --text-primary: var(--color-text);
  --text-secondary: var(--color-text-secondary);
  --text-muted: var(--color-text-secondary);

  --accent: var(--color-focus);
  --accent-fg: var(--surface-base);

  /* Focus & page-level highlight */
  --focus-ring: var(--color-focus);
  --focus-width: 2px;
  --focus-offset: 2px;
  --highlight: var(--color-focus);
  --highlight-width: 2px;
  --highlight-ring: var(--color-highlight-ring);
  --highlight-fill: var(--color-highlight-fill);

  /* SERP preview */
  --serp-title: var(--accent);
  --serp-url: var(--text-secondary);
  --serp-cut-bg: var(--highlight-fill);
  --serp-cut-fg: var(--text-primary);

  /* Status tones */
  --status-ok-bg: var(--surface-raised);
  --status-ok-fg: var(--accent);
  --status-ok-mark: var(--accent);
  --status-ok-border: var(--line);

  --status-warn-bg: var(--surface-hover);
  --status-warn-fg: var(--text-primary);
  --status-warn-mark: var(--text-secondary);
  --status-warn-border: var(--line);

  --status-err-bg: var(--text-primary);
  --status-err-fg: var(--surface-base);
  --status-err-mark: var(--text-primary);
  --status-err-border: transparent;

  --status-idle-bg: transparent;
  --status-idle-fg: var(--text-secondary);
  --status-idle-border: var(--line);

  /* Stroke, elevation & blur */
  --stroke-width: 1px;
  --shadow-color: rgba(0, 0, 0, 0.44);
  --shadow-color-soft: rgba(0, 0, 0, 0.28);

  --shadow-panel:
    0 0 0 var(--stroke-width) var(--line),
    0 var(--space-6) calc(var(--space-8) * 2) var(--shadow-color),
    0 var(--space-1) var(--space-4) var(--shadow-color-soft);
  --shadow-pill: 0 0 0 var(--stroke-width) var(--line);
  --shadow-tag: 0 var(--space-1) var(--space-2) var(--shadow-color-soft);

  --blur-sm: 8px;
  --blur-md: 12px;

  /* Controls & component dimensions */
  --control-height-sm: 40px;
  --control-height-md: 44px;
  --control-height-lg: 48px;
  --control-hit-rescan: 44px;
  --control-icon-size: 40px;
  --control-padding-x: var(--space-4);
  --control-padding-x-compact: var(--space-3);

  --panel-width: 420px;
  --scrollbar-size: var(--space-2);
  --thumb-size: calc(var(--space-6) * 2);
  --gauge-width: 76px;
  --gauge-height: 44px;
  --gauge-stroke: 6px;
  --json-max-height: calc(var(--space-8) * 5);

  --opacity-subtle: 0.4;
  --opacity-muted: 0.55;
  --opacity-placeholder: 0.72;

  /* Motion */
  --ease-out: cubic-bezier(0.2, 0.8, 0.2, 1);

  --duration-press: 120ms;
  --duration-change: 200ms;
  --duration-fade-rise: 300ms;
  --duration-height: 320ms;
  --duration-instant: 0.01ms;

  color-scheme: dark;
}
```

---

## 12. Implementation notes

- `tokens.css` is scoped to `:root, :host` so it works both in the host document and inside the overlay's Shadow DOM.
- `background.js` injects `tokens.css` followed by `overlay.css`; `overlay.css` contains no raw colours, px values, or ms values outside comments.
- JS-generated markup keeps class/state hooks (`is-*`, `--*`) intact and uses tokens for all layout styling; only data-driven swatch colours and SERP width measurements use sampled/offscreen values.
- Motion respects `prefers-reduced-motion`; all animations/transitions collapse to `--duration-instant`.
