# TerraPace website design system

Every page and component uses **only** these tokens. They live in `src/assets/tokens.css` and nowhere else.
If a value isn't here, add a token first and document it here; never hard-code it in a component.

## Colour (matches the app: `mobile/src/theme/tokens.ts`, dark palette)
| Token | Value | Use |
|---|---|---|
| `--c-bg` | `#090A0F` | Page background (app `bg`) |
| `--c-surface` | `#12151F` | Cards, panels (app `card`) |
| `--c-surface-2` | `#181C29` | Raised/inner surfaces (app `cardAlt`) |
| `--c-line` | `#2A3145` | Borders, dividers (app `border`) |
| `--c-text` | `#F2F3F7` | Primary text (app `text`) |
| `--c-text-2` | `#C3C8D6` | Secondary text (app `textSecondary`) |
| `--c-text-3` | `#959CB0` | Captions, meta (app `muted`) |
| `--c-accent` | `#FF5500` | Brand fill: buttons, route line (app `accent`) |
| `--c-on-accent` | `#090A0F` | Text on accent fill (app `onAccent`) |
| `--c-accent-text` | `#FF7433` | Brand colour for text on dark (app `accentText`) |
| `--c-trail` | `#00E676` | Trail/positive (app `trailText`, `ahead`) |
| `--c-behind` | `#FF6B6B` | Slower / behind plan (app `behind`) |
| `--c-glass` | `rgba(18,21,31,0.78)` | Translucent surface over imagery |
| `--c-nav` | `rgba(9,10,15,0.94)` + 16px backdrop blur | Nav bar on every page; nothing shows through |

**Lighting scale** (sky and backdrop only, not for text): `--sky-dawn-1/2/3`, `--sky-day-1/2/3`, `--sky-dusk-1/2/3`, `--sky-night`.
**Contrast:** every text/background pair is at least 4.5:1, the same rule the app's contrast test enforces.

## Typography
One family: **Space Grotesk** (SIL OFL 1.1), self-hosted, weights 500 and 700. Fallback: `system-ui, sans-serif`.

| Token | Size (rem / px) | Line height | Weight | Use |
|---|---|---|---|---|
| `--t-xs` | 0.75 / 12 | 1.4 | 500 | Legal, eyebrow labels |
| `--t-sm` | 0.875 / 14 | 1.5 | 500 | Captions, chips |
| `--t-md` | 1 / 16 | 1.6 | 500 | Body |
| `--t-lg` | 1.25 / 20 | 1.5 | 500 | Lede |
| `--t-xl` | 1.5 / 24 | 1.3 | 700 | Card titles (h3) |
| `--t-2xl` | clamp(1.75, 4vw, 2.5) / 28–40 | 1.1 | 700 | Section titles (h2) |
| `--t-3xl` | clamp(2.25, 6vw, 4.5) / 36–72 | 1.05 | 700 | Page titles (h1) |
| `--t-num` | clamp(3, 8vw, 4.5) / 48–72 | 1 | 700 | Pace readouts (tabular numerals) |

Letter-spacing: headings `-0.02em`; eyebrows `0.14em`, uppercase.

## Spacing: 8 px grid
`--s-1: 8px` · `--s-2: 16px` · `--s-3: 24px` · `--s-4: 32px` · `--s-6: 48px` · `--s-8: 64px` · `--s-12: 96px` · `--s-16: 128px`.
One half-step for hairlines and icon gaps only: `--s-half: 4px`.
Page gutter: `--gutter: clamp(16px, 5vw, 96px)`. Content widths: `--w-text: 760px`, `--w-page: 1120px`.

## Radius
`--r-sm: 8px` (chips, inputs) · `--r-md: 16px` (buttons-in-cards, list rows) · `--r-lg: 24px` (cards, panels) · `--r-xl: 32px` (hero CTA panel) · `--r-pill: 999px` (buttons, pills).

## Shadow / elevation
- `--e-1`: `0 1px 0 rgba(255,255,255,.04) inset, 0 8px 24px -12px rgba(0,0,0,.6)`: cards
- `--e-2`: `0 24px 60px -24px rgba(0,0,0,.7)`: floating panels (HUD)
- `--e-glow`: `0 12px 32px -12px rgba(255,85,0,.7)`: primary buttons, accent glow

## Motion
| Token | Value | Use |
|---|---|---|
| `--m-fast` | 150ms | Hover colour/opacity |
| `--m-base` | 300ms | Button lift, small UI |
| `--m-slow` | 600ms | Panel fades |
| `--ease-out` | `cubic-bezier(0.2, 0.7, 0.2, 1)` | Default |
| `--ease-emph` | `cubic-bezier(0.16, 1, 0.3, 1)` | Emphasised entrances |

**Scroll-linked motion** is driven by scroll position, not time. It is reversible by construction: scrolling back up plays it backwards.
- Each animated element gets a progress value: 0 entering → 1 settled → 0 leaving.
- Entrance: opacity 0→1, translateY 48px→0, scale 0.96→1. Phones also rotate (±24° → ±8° rest).
- Only `transform` and `opacity` animate. No layout properties, ever.
- `prefers-reduced-motion: reduce`: no scroll-linked motion, no 3D. Everything is shown at rest.

## Components (identical on every page)
- **Nav:** fixed, 64px, always `--c-nav` with blur and a 1px bottom line (never transparent); brand left; links Features · Case study · GitHub; primary button "Try it".
- **Footer:** brand + tagline; link row; legal line with the Garmin and Google trademark notices.
- **Buttons:** `.btn-primary` (accent fill, on-accent text, `--e-glow`) and `.btn-ghost` (1px line, text colour). Height 48px (touch target), pill radius, `--t-md` weight 700.
- **Cards:** `--c-glass` or `--c-surface`, 1px `--c-line`, `--r-lg`, `--e-1`, padding `--s-3`/`--s-4`.
- **Chips/pills:** `--t-sm`, `--r-pill`, padding 4px × 12px.
- **Phone frame:** used for app screenshots (2D) and as the 3D model's screen content (same images).

## Breakpoints
360 · 390 (phone) · 768 (tablet) · 1280 (laptop) · 1920 (desktop). Layout switches at **768px** (one column below, two above).
