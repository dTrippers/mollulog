# Design system 2.0

Design system 2.0 (v2) is the shared visual language for screens migrated from the 1.x UI. It covers color, density, and motion tokens, the `app/components/v2/` layout, and the guard that keeps 2.0 code on its own rules.

The 2.0 foundation defines the tokens and rules. Migrated screens and shared components use those rules without changing the 1.x tokens or components that remain in use.

## Naming

- Every 2.0 token uses the `v2-` prefix: `--v2-*` raw variables, `--color-v2-*` theme entries, `--spacing-v2-*`, `--transition-duration-v2-*`, and `--ease-v2-*`.
- Utilities keep the prefix: `bg-v2-canvas`, `text-v2-fg-tertiary`, `ring-v2-focus`, `py-v2-row-y`, `gap-v2-block-gap`, `min-h-v2-row-min`, `duration-v2-base`, `ease-v2-enter`.
- The cleanup step (MLLG-121) removes the prefix and renames the tokens. Until then, do not drop the prefix or reuse these names for 1.x values.

## Color tokens

Color tokens are defined in `app/tailwind.css`. Raw `--v2-*` variables live in `:root` (light) and `.dark` (dark), and `@theme inline` exposes them as `--color-v2-*`. The 1.x pattern is the same.

| Token / utility | Light | Dark | Use |
|---|---|---|---|
| `bg-v2-canvas` | `oklch(0.97 0 0)` | `oklch(0.235 0 0)` | Page background. A pinned `PageToolbar` floats on it at 94% (`bg-v2-canvas/94`) with `backdrop-blur-md`, so it keeps the page color over the content scrolling under it |
| `bg-v2-surface` | `oklch(1 0 0)` | `oklch(0.27 0 0)` | Content blocks |
| `bg-v2-inset` | `oklch(0.955 0 0)` | `oklch(0.33 0 0)` | Secondary areas, attribute badge background, image placeholder |
| `divide-v2-divider`, `bg-v2-divider` | `oklch(0.92 0 0)` | `oklch(0.40 0 0)` | List dividers and timeline lines |
| `bg-v2-scrim` | `oklch(0 0 0 / 70%)` | `oklch(0 0 0 / 70%)` | Label chip on an image |
| `text-v2-fg` | `oklch(0.205 0 0)` | `oklch(0.985 0 0)` | Primary text |
| `text-v2-fg-secondary` | `oklch(0.439 0 0)` | `oklch(0.85 0 0)` | Secondary text, figures |
| `text-v2-fg-tertiary` | `oklch(0.52 0 0)` | `oklch(0.78 0 0)` | Types, labels, remaining time (text that must be read, 4.5:1 or higher) |
| `bg-v2-accent`, `text-v2-on-accent` | `oklch(0.53 0.13 252)` / `oklch(1 0 0)` | `oklch(0.74 0.11 250)` / `oklch(0.205 0 0)` | Accent fill and its foreground |
| `bg-v2-accent-solid`, `text-v2-on-accent-solid` | `oklch(0.623 0.214 259.815)` / `oklch(0.985 0 0)` | same | `primary` button fill, the DS 1.0 primary blue with white text in both themes. Send and consent buttons that stand in for `primary` use it too |
| `bg-v2-accent-subtle` | `oklch(0.955 0.03 250)` | `oklch(0.32 0.04 250)` | Subtle accent surface |
| `text-v2-link` | `var(--v2-accent)` | `var(--v2-accent)` | Underlined links in news post Markdown |
| `text-v2-on-media` | `oklch(1 0 0)` | `oklch(1 0 0)` | Text on a scrim |
| `bg-v2-favorite-neutral-badge` | `rgb(0 0 0 / 85%)` | same | Count badge on a student image when not personally favorited |
| `text-v2-fg-disabled` | `oklch(0.72 0 0)` | `oklch(0.56 0 0)` | Disabled text and icons (exempt from the 4.5:1 rule) |
| `bg-v2-elevated` | `oklch(1 0 0)` | `oklch(0.36 0 0)` | Dialogs. Brighter than surface in dark mode |
| `v2-floating-inverse` (utility) | `oklch(0.22 0.015 255 / 92%)` | `oklch(0.94 0.01 255 / 92%)` | Inverse floating surface: `PageActionBar` and toasts, a capsule in the inverse lightness of the page (dark over the light theme, light over the dark theme). The utility sets the surface and maps the v2 text, fill, divider, accent, and status tokens inside it to the `--v2-inverse-*` set, so `Button` variants and `StatusNotice` work unchanged. Inside it, `danger-subtle` is a red tint with red text from the same hue (`oklch(0.33 0.09 25)` with `oklch(0.78 0.128 22.1)` light, `oklch(0.885 0.05 30)` with `oklch(0.46 0.18 28)` dark). Text contrast is 4.5:1 or higher with the surface composited over black and over white (measured) |
| `bg-v2-popover-surface` | `rgb(255 255 255 / 94%)` | `rgb(24 24 24 / 94%)` | Floating surface in the page lightness: popovers, menus, the mobile action bar, the tab hint, and chart tooltips |
| `border-v2-popover-divider` | `rgb(0 0 0 / 18%)` | `rgb(255 255 255 / 22%)` | Action divider inside a floating surface |
| `shadow-v2-popover` | `0 10px 15px -3px` and `0 4px 6px -4px` in `rgb(0 0 0 / 10%)` | same offsets in `rgb(0 0 0 / 40%)` | Separates a popover, menu, or tooltip on `bg-v2-popover-surface` from the content below. These have no border or ring |
| `bg-v2-nav` | `oklch(0.945 0 0)` | `oklch(0.205 0 0)` | Shared navigation shell surface. Tertiary-label contrast: 4.69:1 light, 8.95:1 dark; offset focus-ring contrast: 3.20:1 light, 6.79:1 dark (measured) |
| `bg-v2-nav-active` | `oklch(0.89 0 0)` | `oklch(0.30 0 0)` | Selected navigation row and collapsed active group |
| `bg-v2-unread`, `text-v2-on-unread` | `oklch(0.577 0.245 27.325)` / `oklch(1 0 0)` | `oklch(0.704 0.191 22.216)` / `oklch(0.205 0 0)` | Navigation attention dots (new content, operator-highlighted menus) and count pills. Pill text contrast: 4.76:1 light, 6.19:1 dark (measured) |
| `bg-v2-account-dot` | `oklch(0.68 0.16 80)` | `oklch(0.828 0.189 84.429)` | Navigation account dots: something in the signed-in user's own data to check. Against `bg-v2-nav`: 2.49:1 light, 10.43:1 dark (measured). Light stays below 3:1 by choice so the dot still reads as yellow; the row label carries the meaning for screen readers |
| `bg-v2-banner-red`, `text-v2-banner-red-fg` | `oklch(0.95 0.025 25)` / `oklch(0.39 0.14 25)` | `oklch(0.30 0.06 25)` / `oklch(0.86 0.10 25)` | Red SiteBanner fill and text; contrast 8.83:1 light, 8.45:1 dark (measured) |
| `bg-v2-banner-green`, `text-v2-banner-green-fg` | `oklch(0.95 0.025 150)` / `oklch(0.4 0.11 150)` | `oklch(0.30 0.05 150)` / `oklch(0.86 0.09 150)` | Green SiteBanner fill and text; contrast 7.64:1 light, 9.03:1 dark (measured) |
| `bg-v2-banner-blue`, `text-v2-banner-blue-fg` | `oklch(0.97 0.018 237)` / `oklch(0.48 0.12 240)` | `oklch(0.30 0.05 240)` / `oklch(0.86 0.08 235)` | Blue SiteBanner fill and text; contrast 5.86:1 light, 8.98:1 dark (measured; light values follow the approved mockup) |
| `bg-v2-banner-pink`, `text-v2-banner-pink-fg` | `oklch(0.95 0.025 340)` / `oklch(0.4 0.12 340)` | `oklch(0.30 0.05 340)` / `oklch(0.86 0.08 340)` | Pink SiteBanner fill and text; contrast 8.42:1 light, 8.82:1 dark (measured) |
| `bg-v2-banner-black`, `text-v2-banner-black-fg` | `oklch(0.89 0 0)` / `oklch(0.35 0 0)` | `oklch(0.30 0 0)` / `oklch(0.90 0 0)` | Neutral SiteBanner fill and text; contrast 8.13:1 light, 10.12:1 dark (measured) |
| `bg-v2-backdrop` | `oklch(0 0 0 / 30%)` | `oklch(0 0 0 / 55%)` | Sheet backdrop |
| `bg-v2-highlight` | accent at 16% | accent at 20% | Emphasis overlay for programmatic panel and featured-content targets, the selected card-flip strategy column, and the treasure hunt placement preview |
| `text-v2-info` | `var(--v2-accent)` | `var(--v2-accent)` | Information status text; separate semantic token with the link color |
| `bg-v2-ai-gradient` | `linear-gradient(135deg, oklch(0.623 0.214 259.815), oklch(0.606 0.25 292.717))` | `linear-gradient(135deg, oklch(0.707 0.165 254.624), oklch(0.702 0.183 293.541))` | AI accents only: the tile behind the one-color Arona Intelligence mark and AI label text (with `bg-clip-text`). The gradient Arona Intelligence mark does not use it; see `--v2-ai-sky` |
| `--v2-ai-sky` | `oklch(0.685 0.169 237.323)` | `oklch(0.746 0.16 232.661)` | Arona sky in the gradient Arona Intelligence mark (`AronaGradientMark`): a diagonal gradient across the mark's box on the 24 grid, (6.5, 1.5) to (19.5, 23.5), holds sky for its first 40% and then runs into `--v2-ai-to` (purple) at the bottom right. Sky covers most of the mark. Not a Tailwind utility |
| `shadow-v2-ai-glow` | `0 0 1.25rem oklch(0.606 0.25 292.717 / 16%)` | `0 0 1.25rem oklch(0.702 0.183 293.541 / 24%)` | AI input focus glow |
| `animate-v2-ai-working` | `v2-ai-working 2s ease-in-out infinite` | same | AI working halo; stopped by reduced motion |
| `v2-arona-loop-left`, `v2-arona-loop-right`, `v2-arona-halo` | 2.4s `ease-in-out` infinite; the right loop starts 0.45s into its cycle (`animation-delay: -0.45s`) | same | Flutter of the Arona Intelligence mark: the loops sway from their base and the halo bobs. Applied only through the opt-in `animated` prop of `AronaMark` and `AronaGradientMark`, which also lets the SVG show the raised halo past its box. Runs only under `prefers-reduced-motion: no-preference`, the custom-CSS form of `motion-safe:` |
| `text-v2-dev-accent`, `bg-v2-dev-accent` | `oklch(0.623 0.214 259.815)` | same | Blue emphasis and illustration accents on the developers introduction. Tint with `/5`, `/10`, or `/25` when the surface needs a lighter treatment |
| `bg-v2-dev-accent-strong` | `oklch(0.515 0.215 263.6)` | same | Developers introduction CTA fill; supports white text in normal and hover states |
| `text-v2-dev-on-accent` | `oklch(0.985 0 0)` | same | Text and icons on a developers introduction accent fill |
| `shadow-v2-dev-shadow` | `oklch(0 0 0)` | same | Developers introduction diagram node shadows only; use `/5` in light mode and `/20` in dark mode to preserve the approved shadow strength |
| `shadow-v2-marker` | `inset 0 0 0 1px var(--v2-marker-shade), 0 0 0 1px var(--v2-marker-light)` (fixed: `oklch(0.2 0 0 / 80%)` and `oklch(1 0 0 / 90%)`) | same | Recognized-cell marker over a game screenshot: a dark inner ring and a light outer ring, so the marker stays visible on any screenshot. The screenshot colors do not follow the theme, so the rings are fixed. Pair with `border-2 border-v2-focus bg-v2-highlight`. |
| `bg-v2-hover` | `oklch(0.205 0 0 / 5%)` | `oklch(1 0 0 / 7%)` | Transparent hover fill for unfilled rows and controls; overlay on filled controls |
| `bg-v2-filled-hover` | `oklch(0.94 0 0)` | `oklch(0.37 0 0)` | Opaque hover fill for inset buttons and rows |
| `border-v2-control-border` | `oklch(0.968 0 0)` | `oklch(0.388 0 0)` | Idle boundary for text inputs, selects, textareas, and grouped inputs. The value is the former 40% border over `bg-v2-surface`, made opaque; do not add an opacity modifier. Not for cards, buttons, or region separation. |
| `border-v2-control-border-strong`, `ring-v2-control-border-strong` | `oklch(0.92 0 0)` | `oklch(0.55 0 0)` | Focused input boundary (paired with the focus ring), hover boundary, and the upload drop zone. |
| `bg-v2-switch-off` | `oklch(0.64 0 0)` | `oklch(0.56 0 0)` | Switch off-track fill (3:1 against surface). Not for text or input borders. |
| `ring-v2-focus`, `outline-v2-focus` | `var(--v2-accent)` | `var(--v2-accent)` | Focus ring, 2px with 2px offset (3:1 or higher) |
| `text-v2-success` | `oklch(0.527 0.154 150.069)` | `oklch(0.792 0.209 151.711)` | Confirmed pill text and completed icons |
| `bg-v2-success-subtle` | `oklch(0.982 0.018 155.826)` | `oklch(0.31 0.065 152.934)` | Success pill background |
| `text-v2-danger` | `oklch(0.505 0.213 27.518)` | `oklch(0.704 0.191 22.216)` | Status: label of a danger `PanelAction` on `bg-v2-danger-subtle`. Failure states (upload expired, recognition failed, failed file) also use it (D5), and so does a calculated shortfall (`450개 부족`). 4.5:1 or higher on subtle, surface, and canvas |
| `bg-v2-danger-subtle` | `oklch(0.971 0.013 17.38)` | `oklch(0.31 0.092 26.042)` | Status: background of a danger `PanelAction`, of a failed value in a review table, and of a 부족 status pill. Text on it: 8.4:1 light, 5.2:1 dark (measured) |
| `bg-v2-danger-solid`, `text-v2-on-danger` | `oklch(0.552 0.205 24.53)` / `oklch(1 0 0)` | `oklch(0.586 0.201 26.79)` / `oklch(1 0 0)` | Filled destructive `Button` (`danger`): GitHub Primer `bgColor-danger-emphasis` (#cf222e light / #da3633 dark) with white text. Measured contrast: rest 5.36:1 light and 4.61:1 dark; hover at 90% opacity 4.73:1 on the light surface (#fff) and 5.25:1 on the dark surface (`oklch(0.27 0 0)`), blended in sRGB gamma space |
| `bg-v2-warning-subtle` | `oklch(0.965 0.05 95)` | `oklch(0.33 0.07 75)` | Status: background of a value that needs confirmation (D6). The text on it keeps `text-v2-fg` (16.8:1 light, 18.0:1 dark, measured). The tone is the background only; the label carries the meaning |
| `text-v2-live`, `bg-v2-live` | `oklch(0.505 0.213 27.518)` | `oklch(0.704 0.191 22.216)` | In-progress dot and label (domain) |
| `text-v2-favorite` | `oklch(0.577 0.245 27.325)` | `oklch(0.704 0.191 22.216)` | Favorite heart (domain). Red, the same hue family as live; the heart shape carries the meaning |
| `text-v2-warning` | `oklch(0.55 0.163 48.998)` | `oklch(0.828 0.189 84.429)` | Ending soon, recruitment-period caution, a restriction notice, and a loss notice (something the user will lose, such as currency left unspent). Pair with an icon and text, semibold |
| `text-v2-perk` | `oklch(0.52 0.105 223.128)` | `oklch(0.865 0.127 207.078)` | Benefit, such as a free-recruit special case. Pair with a star icon and text, semibold |
| `text-v2-star` | `oklch(0.795 0.184 86.047)` | `oklch(0.852 0.199 91.936)` | Star-tier icons (★ marks in tier pickers and target tier faces). A non-text marker like `attr-yellow`; always paired with the tier number or an accessible tier name |
| `text-v2-relationship` | `oklch(0.645 0.246 16.439)` | `oklch(0.712 0.194 13.428)` | Relationship-rank heart (domain), placed before the rank number. A non-text marker like `text-v2-star`; always paired with the number. Measured contrast: 3.76:1 on the light surface, 5.27:1 on the dark surface |
| `text-v2-ap` | `oklch(0.448 0.119 151.328)` | `oklch(0.871 0.15 154.449)` | AP totals and stage costs; measured contrast is 17.0:1 light and 11.7:1 dark on surface |
| `text-v2-perk-on-media` | `#fdba74` | same | Bonus label on a `bg-v2-scrim`; fixed orange-300 in both themes so it stays legible over the dark image scrim |
| `bg-v2-selected-on-media` | `oklch(0.6 0.15 252)` | same | Selected mark on a student portrait: a small circle with a white check (`text-v2-on-media`) and no border. One deep blue in both themes so the mark stays visible on bright and dark portraits |
| `bg-v2-item-rarity-1…4` | `#f5f5f5` / `#bfdbfe` / `#fed7aa` / `#e9d5ff` | `#737373` / `#93c5fd` / `#fdba74` / `#d8b4fe` | Resource thumbnail backgrounds, copied from the 1.x neutral-100/neutral-500, blue-200/blue-300, orange-200/orange-300, and purple-200/purple-300 values |
| `bg-v2-recruitment-tier-1/2/3` | `oklch(0.488 0.243 264.376)` / `oklch(0.555 0.163 48.998)` / `oklch(0.496 0.265 301.924)` | `oklch(0.707 0.165 254.624)` / `oklch(0.828 0.189 84.429)` / `oklch(0.714 0.203 305.504)` | Recruitment rarity markers. The visual marker is paired with a star-rarity accessible label |
| `bg-v2-treasure-heat-0…5` | `oklch(0.96 0.02 255)` / `oklch(0.91 0.04 255)` / `oklch(0.86 0.07 255)` / `oklch(0.80 0.10 255)` / `oklch(0.74 0.13 255)` / `oklch(0.68 0.16 255)` | `oklch(0.30 0.055 255)` / `oklch(0.35 0.075 255)` / `oklch(0.40 0.095 255)` / `oklch(0.45 0.115 255)` / `oklch(0.50 0.135 255)` / `oklch(0.55 0.155 255)` | Blue treasure probability heatmap: 0, ≤20%, ≤40%, ≤60%, ≤80%, and >80%. Percent text contrast is at least 6.19:1 light and 4.90:1 dark |
| `bg-v2-selected`, `text-v2-on-selected` | `oklch(0.205 0 0)` / `oklch(1 0 0)` | `oklch(0.985 0 0)` / `oklch(0.205 0 0)` | Selected filter chip (interaction state, not a status color). Filled dark in light mode, filled light in dark mode |
| `bg-v2-action-pair` | `oklch(0.905 0 0)` | `oklch(0.46 0 0)` | Pill that groups a skill's student with its target on an inset timeline row, one step darker (light) or brighter (dark) than inset. It groups faces, so it carries no meaning alone; the arrow on it (`text-v2-fg-secondary`) measures 5.88:1 light and 4.51:1 dark |
| `bg-v2-start-skill-early`, `text-v2-on-start-skill-early` | `oklch(0.962 0.059 95.617)` / `oklch(0.414 0.112 45.904)` | `oklch(0.279 0.077 45.635)` / `oklch(0.924 0.12 95.746)` | Starting skill order 1-3 on a portrait (domain, amber as the raid rank screen marks it). The number carries the meaning. Measured contrast 8.17:1 light, 12.03:1 dark |
| `bg-v2-start-skill-late`, `text-v2-on-start-skill-late` | `oklch(0.932 0.032 255.585)` / `oklch(0.379 0.146 265.522)` | `oklch(0.282 0.091 267.935)` / `oklch(0.882 0.059 254.128)` | Starting skill order 4 and later on a portrait (domain, blue). Measured contrast 8.53:1 light, 10.35:1 dark |
| `text-v2-new` | `oklch(0.905 0.182 98.111)` | `oklch(0.905 0.182 98.111)` | "New" label on a scrim (domain) |
| `bg-v2-attr-red` | `oklch(0.637 0.237 25.331)` | `oklch(0.704 0.191 22.216)` | 폭발 (`explosive`), 경장갑 (`light`), 스트라이커 (`striker`) |
| `bg-v2-attr-yellow` | `oklch(0.795 0.184 86.047)` | `oklch(0.852 0.199 91.936)` | 관통 (`piercing`), 중장갑 (`heavy`) |
| `bg-v2-attr-blue` | `oklch(0.623 0.214 259.815)` | `oklch(0.707 0.165 254.624)` | 신비 (`mystic`), 특수장갑 (`special`), 스페셜 (`special`) |
| `bg-v2-attr-purple` | `oklch(0.627 0.265 303.9)` | `oklch(0.714 0.203 305.504)` | 진동 (`sonic`), 탄력장갑 (`elastic`) |
| `bg-v2-attr-green` | `oklch(0.627 0.194 149.214)` | `oklch(0.792 0.209 151.711)` | 분해 (`chemical`), 복합장갑 (`composite`) |
| `bg-v2-attr-grey` | `oklch(0.556 0 0)` | `oklch(0.708 0 0)` | 일반 (`normal`) |

Surface hierarchy:

- Dark v2 surfaces: canvas is the darkest, then surface, then inset. Each step is brighter.
- The shared desktop NavigationBar uses `bg-sidebar`; its dark surface (0.215) is slightly darker than the v2 canvas (0.235).
- Light: surface is the brightest. Canvas (0.97) and inset (0.955) are both light grays, with inset slightly darker than canvas. Light does not simply invert dark.
- Text tiers `fg`, `fg-secondary`, and `fg-tertiary` stay at 4.5:1 or higher on surface, canvas, inset, and hover backgrounds.

## Density tokens

Density tokens are spacing tokens in a plain `@theme` block so utilities can read their CSS variables. Do not move them into `@theme inline`.

| Token / utility | Desktop | 767px or narrower | `pointer: coarse` | Use |
|---|---|---|---|---|
| `py-v2-row-y` / `--spacing-v2-row-y` | 0.375rem | same | same | Row vertical padding |
| `px-v2-row-x` / `--spacing-v2-row-x` | 0.5rem | same | same | Row horizontal padding |
| `gap-v2-media-gap` / `--spacing-v2-media-gap` | 0.75rem | same | same | Thumbnail to text |
| `gap-v2-list-gap` / `--spacing-v2-list-gap` | 0.125rem | same | same | Between items |
| `gap-v2-group-gap` / `--spacing-v2-group-gap` | 1rem | same | same | Between groups inside a block |
| `p-v2-block-p` / `--spacing-v2-block-p` | 1rem | 0.875rem | same | Block padding |
| `gap-v2-block-gap` / `--spacing-v2-block-gap` | 0.75rem | 0.5rem | same | Between blocks |
| `gap-v2-section-gap` / `--spacing-v2-section-gap` | 2rem | same | same | Between unboxed page sections |
| `p-v2-tile-p` / `--spacing-v2-tile-p` | 0.75rem | same | same | Padding for shop tiles and compact surface blocks |
| `gap-x-v2-column-gap` / `--spacing-v2-column-gap` | 2rem | same | same | Between columns (narrow layouts stack vertically) |
| `min-h-v2-row-min` / `--spacing-v2-row-min` | 2.25rem | same | same | Minimum row height (36px). List rows only (futures, home, panels, tabs, switches). Do not use it for controls |
| `min-h-v2-control-min` / `--spacing-v2-control-min` | 2rem | same | same | Default button height (32px) on every layout; `size="sm"` stays 28px. Keep controls compact; do not size visible controls, chips, or rows to a 44px touch target. An invisible hit-area extension may be used only if it adds no layout space, does not overlap adjacent controls, and is not based on a fixed touch height. Render button-styled links with `v2ButtonClassName` instead of copying the classes, and use `size` instead of height overrides |
| `min-h-v2-input-min` / `--spacing-v2-input-min` | 1.75rem | same | same | Number and text inputs are 28px on every layout, the same height as `ToggleChip`, so they line up in one row. `Select` and `SearchInput` follow the 32px control token. Keep mobile text inputs at `text-base` to avoid iOS zoom |

## Button variants

- `text` is a secondary action with a hover background. `link` is an inline add or secondary action aligned to a field edge: it has no horizontal padding or hover background, and hover changes only the text color.
- `danger-text` is `text` in `text-v2-danger`, for a small action that ends something, such as 로그아웃 under the 더보기 settings. It follows the same rule as `text`: keep it next to the content it belongs to, not as a row's or panel's own action.
- An action must look pressable at rest. `text` and `link` show no boundary until hover, so they read as plain text; do not use them for a row's or panel's own actions (for example 되돌리기, 삭제, 수급 완료, 저장). Use `secondary` (or `primary`, `danger`, `danger-subtle` by meaning), or `IconButton` with an accessible name. Keep `text` and `link` for actions placed next to a label or field edge, as above.
- Buttons that sit together in a row or repeat across rows share one width or one size, so their edges line up; do not let each label set its own width.
- Use the v2 `Select`, `Checkbox`, `Switch`, and `NumberInput` primitives. Do not render the browser's native select, checkbox, or number input in v2 screens.

## Numeric and date formats

- Use Tailwind's `tabular-nums` for every number, date, time, count, and remaining duration. Do not add a numeric-only utility.
- Dates and periods: `MM/DD ~ MM/DD`. Period with time: `MM/DD HH:mm ~ MM/DD HH:mm`.
- Past records whose year may differ, such as a news post date: `YYYY/MM/DD`.
- Past periods whose year may differ, such as a raid season: `YYYY/MM/DD ~ MM/DD`. The end carries the year only when it differs: `2023/12/26 ~ 2024/01/02`.
- Remaining time: `N일 남음` for a running period, `N일 후 시작` for a future one.
- Counts: thousands separator, for example `1,234`.
- Chart axes show full digits with a thousands separator (`50,000`), not `K` or `M`.
- Comparison tables: right-align the date and figure columns so rows compare by digit position.
- Show each value in its own unit, and compare or subtract only values of the same unit. A difference between 청휘석 and a recruit count (for example "차이 30회") is meaningless.

## Status and domain

- `success` is status. It means confirmed or completed.
- `danger` is status. As an action, use it only to clear or revert an applied filter, selection, or input, or for a destructive action. Always pair it with a verb label, such as "초기화". Show the action only when there is something to clear. As a state, it marks a failure and a calculated shortfall. `danger` shares values with `live` and `attr-red`, but it is a separate token because the meaning differs.
- The v2 `Button` `danger` variant is for destructive actions that need a strong red fill, such as deleting a key, application, or connection. The `danger-subtle` variant is for reversible reset, cancel, or exclusion actions. Keep `PanelAction` and status notices on `text-v2-danger` and `bg-v2-danger-subtle`.
- In a resource calculation, a calculated shortfall uses `danger` and shows the missing count with its unit (`450개 부족`). A certain surplus uses `success` and shows `충분`, without the surplus count unless the screen is about it. Where the calculation gives an estimated range (for example the range between the top 10% and bottom 10% of a recruitment plan's simulated outcomes) and the range includes a shortfall while the central estimate does not, show the `warning` state `주의`, never `충분`.
- `neutral` `PanelAction` is for helper actions that do not clear state, such as "모두 보기". Do not use `danger` for them.
- `live`, `favorite`, `new`, and `attr-*` are domain colors. They describe content, not state.
- Do not use color alone to convey meaning. Pair color with a text label or a distinct icon shape; an icon-only element (for example the favorite heart or the completed check) needs an accessible name.
- `attr-*` and `live` always carry a text label.
- AP, bonus, and heatmap text was measured against both themes with the WCAG relative-luminance contrast formula. AP and bonus text is 17.0:1 light / 11.7:1 dark on surface; treasure cell text is at least 6.19:1 light / 4.90:1 dark across heat levels. Recruitment rarity tokens are non-text markers and are paired with an accessible star-rarity label.
- Among recruitment labels, only `new` (신규) is colored. Other labels such as 한정 복각, 복각, and 배포 stay as `text-v2-on-media` text on the scrim.
- In dark mode, `live` and `attr-red` share the same value. Always show them with their labels.
- The light `attr-yellow` stripe has low contrast (about 1.68:1). The text label carries the meaning, so the stripe stays.
- Show terrain adaptation ranks with the rank icons (`TerrainRanks`, `terrainAdaptationIconUrl`), not `SS` / `S` / `A` text. The icon carries `적성 <rank>` as its accessible name.

## Screen design rules

These rules come from the product owner's reviews of design proposals and implemented screens. They apply to every v2 screen and to every design proposal for one. Criteria that apply only to one kind of screen, such as a comparison list or a resource planner, are in [design criteria](./design-criteria/README.md); read the file for the kind of screen you design.

- A designer who wants to depart from a rule marks the departure on the proposal with the reason, so the owner can approve or reject it. An implementation does not depart from a rule without that approval.
- Each rule states its scope. Do not stretch a rule past it: the tier star color is for growth tiers, not for the free-recruit perk star.
- When the owner states a preference in a review that applies beyond the screen under review, add it here once the owner approves the wording. Merge it into the rule it sharpens before adding a new line.

### Keep what the current screen offers

- A redesign keeps every capability, label, and link the current production screen offers. Removing, renaming, or moving one is a proposal for the owner, never a silent change. Lack of space is not a reason to drop a capability; rearrange instead.
- Keep the existing label names (for example 픽업 외 모집 가능). Do not invent a new label for an existing concept.
- Where MolluLog mirrors the game, follow the in-game layout and notation: the shop grid's columns, base and bonus drops as the same icon in different colors, tier stars, and the exclusive weapon icon.
- Compare a redesign with the current screen. A new structure that reads worse than the current one is a regression, not a trade-off; keep the current structure for that part.

### Sections and controls

- Each section or card has one role. Do not put read-only status or a summary in the same card as the settings or actions that change it; a card that shows AP spending does not also hold the AP refill control.
- A component offers at most two directly editable controls by default. When three or more parameters can change, the default view shows the result, and the inputs open from a compact action: a bottom sheet, a modal, or an edit mode. Keep fixed, always-visible space for what the primary task needs, such as a student list that expands for entry; which components stay on screen is a choice by importance, not a rule to fold every input.
- A step in the user's plan belongs in Main, not in an Aside. Secondary content, such as a video list, does not take a large share of the screen.
- A screen where the Sensei enters many values at once keeps unsaved input in the browser and restores it on the next visit with a notice and a 되돌리기 action.

### Information

- Show each fact once, with the fewest elements that carry it. Do not repeat it inside and outside a card, in a tab and in the Aside beside it, or in a badge and the banner below it. Do not split one fact, such as `2,180 AP → 보고서 109개`, across nested cards and lines of sub-labels.
- Information that stays on screen must help a decision. Remove constants, values that are always zero, and rules that apply to every user, or move them behind an action (a tooltip, popover, or bottom sheet).
- A screen shows labels, values, controls, and real errors. A description, caption, hint, note, tag, or placeholder is an exception, not a default part of a title, section, link, field, or row. A concise screen beats an explanatory one.
- Do not add text that restates or narrates what the screen already shows: the title, a label, a value, the current state, where a value came from, what a control obviously does, or what neighbouring rows show. A total score shown alone already says that only the total was recorded, so a "합산만 기록" tag repeats it; a row marked "마지막 소탕" repeats what the next row shows by leaving that item out. A placeholder does not repeat its field's label.
- Explain only what the user cannot infer and would otherwise get wrong: a control or value that is not intuitive, or an interaction that exists only on this screen. Use one short phrase where it is needed, and put anything longer behind a tooltip, `HintChip`, or help action. Explain a type or category once, not on every item that has it: a type explained in a chip popover is not repeated on each card.
- A page header may carry one sentence that states what the page is for. It never explains how to operate the page.
- An Aside link's description is a noun phrase that says what the linked screen does ("아이템 구매에 필요한 AP 계산"), not a sentence, and does not repeat the link title.
- An error message is one short sentence that names what failed, or the field and the problem ("최대 점수(N)보다 높아요.", "점수를 확인해 주세요."). Do not tell the user how to fix it or add context the screen already shows; next to a retry action, do not add "잠시 후 다시 시도해 주세요" or "일시적인 문제일 수 있어요".
- Do not show internal or system labels the user cannot interpret, such as IDs, code names, or internal cost terms.
- A notice about something the user will lose or cannot do (unspent currency, a pickup that cannot be recruited) uses the warning style, not a neutral information line. A notice about one item (a student, a row) sits at that item, as an inline mark or icon beside its name, not as a notice at the top of the screen.

### Labels and values

- A section title or a calculated value carries a label that states exactly what it measures, readable from the screen alone (필요 소탕, 예상 범위 (80%)). A number with only its unit ("n회 (x~y)") is not enough, and neither is a name whose definition the screen does not show (기준 점수). The label follows the screen's subject and direction: on an AP screen, rewards obtained by spending AP are not 예상 수급, which reads as AP coming in.
- A status such as 충분 or 부족 sits beside the value it qualifies, on mobile as well.
- Value cells in one row label their values the same way (for example a small label above each value), not some unlabelled, some to the left, and some above. A statistic that cannot be read from its value alone, such as the most common growth tier, gets a short label (최다 편성).
- A calculated result that is not ready or failed shows that state. Never show it as 0, 충분, or any other value it does not have.
- A result for a currency allows several acquisition and consumption sources. A display with one slot per currency is a defect.
- UI copy uses the domain terms below and polite, neutral wording. Avoid casual or condescending words (갖고 있는, 키운다) and labels that read as a judgment of the user (운).

### Domain terms

UI copy uses these terms for these game and product concepts. Add a term here only when it names a concept of the game or of MolluLog's calculations, its meaning is settled, and it applies beyond one screen. Everyday words (개수, 부족, 충분) and one screen's section or column labels are not domain terms; status labels are set in Status and domain. Keep in-game official names (items, currencies, content) as the game writes them.

| Term | Meaning | Do not use |
| --- | --- | --- |
| 평균 | The recruitment count averaged with the pickup pity (천장) applied; the average without the pity is 평균 (천장 미반영) | 평균 (천장 반영), 천장 반영 평균 |
| 초회 클리어 | A stage's first-clear reward | 처음 클리어 |
| 대상 스테이지 | The stages the calculation may use | 켜 둔 스테이지 |
| 필요 소탕 | The sweeps the calculation requires; extra sweeps the user enters are 추가 소탕 | 자동 소탕 |
| 모집 기간 | The period a recruitment banner runs | 모집 |
| 사용 기한 | The last time a ticket or item can be used (BAQL Item.expiresAt); a product's sale period is 기간 | 유효기간, 모집 기간 |
| 모집 횟수 | A count of recruits (pulls), in 회 | 필요 인원, n명 |
| 10회 모집 티켓 | The in-game 10-pull ticket, including the one bought with mileage | 마일리지 티켓 |
| 픽업 외 모집 가능 | A student also obtainable outside its pickup | 픽업 아님 |
| 관심 학생 | A student the user marked; removing it is 관심 학생에서 제외 | 목표 해제 |
| 보유 수량, 현재 성급, 목표 성급 | What the user owns now, and the tier they have and want | 현재, 목표 (alone) |
| 모집한 학생, 모집하지 않은 학생 (미모집) | Whether the account has recruited a student | 보유 학생, 미보유 |
| 통상 | A student whose acquisition type is regular (BAQL `acquisitionType` `regular`): not limited, fes, event reward, or archive | 상시 |

### Icons and images

- Show game objects (currencies, items, students, the exclusive weapon) with their game images, not their names or a generic icon.
- Show a value that belongs to a game object next to that object's game image, such as a boss's usage rate next to the boss image. Do not invent a new visual notation, such as pictograms or a custom chart, for a value that an existing image and a number can show.
- When readers compare the same value across the rows of a list, a plain bar or level dots in a neutral color may sit next to the number or label so the rows compare at a glance. Use the same bar or dots in every row, and keep the number or label.
- Keep status, category, and count labels as text. Do not replace them with icons.
- A group of icons that can overflow shows a fixed number of icons, then +N for the rest, as the 미래시 list does. Do not replace the icons with a count phrase such as "9개 보스".
- Game icon images carry transparent padding, so they look smaller than their box. Size them by the visible object, next to the text they go with.
- Growth-tier stars use `text-v2-star`, and the exclusive weapon uses its game icon (`TierInput`, `GrowthTier`).
- Show a student with `StudentThumb`'s name and variant (이격명) presentation rather than a new one: the caption under a thumbnail is two lines, the name and then the variant. Wherever a student is identified, including dialogs and lists, keep the variant; a name without it can mean a different student.
- Never crop a student image arbitrarily. A name overlay sits in the bottom-left corner and does not cover the face or outfit.
- The selected mark on a portrait is small: `bg-v2-selected-on-media` with a white check and no border.
- Do not show event progress as a progress bar.
- A list row whose content image is missing keeps the bg-v2-inset box and shows the content-type icon of getContentTypeIcon (ContentMedia) in text-v2-fg-tertiary. Do not leave an empty box.

### Layout and spacing

- Density is two separate judgments. Controls stay compact (see `min-h-v2-control-min` and `min-h-v2-input-min`); do not enlarge them. Space between elements is generous enough that a block with many elements does not look cramped; when it does, add space between elements or quiet secondary ones, not larger controls.
- UI that appears and disappears, such as a save status, never sits in the layout flow, where it pushes the content below it. Use an overlay: autosave status uses `primitives/SaveToast`.
- An element that floats over content, such as a floating action bar, toolbar, toast, menu, popover, or tooltip, uses a translucent surface with a backdrop blur, so it reads as a layer above the content without hiding it. Use the floating surface tokens with `backdrop-blur-md`; do not make a new opaque floating surface. A popover, menu, or tooltip has no border or ring; `shadow-v2-popover` separates it from the content. A dialog panel is excluded: its backdrop already separates it from the page.
- Group with spacing, surface fills, lightness steps, and shadow, not borders. Do not add a border to a card, section, button, chip, badge, list item, or floating surface, or to raise contrast. A border, outline, ring, or divider appears only where this guide names it: the input boundary (`border-v2-control-border`, and `-strong` on focus or hover), the bordered field for values of one domain (below), the focus ring, the quick-view outline and its action divider, the upload drop zone, the recognized-cell marker over a screenshot, the 내 학생 row's hairline ring, the `SectionTabs` underline, row and column lines in a data table, timeline lines, the divider before a different kind of row, and the scanner review's compact row actions. Any other one is a departure the owner approves first. A border in existing code is not a precedent.
- Items in a list have no borders between them; keep a divider only where it separates a different kind of row, such as the row that adds a goal. A total row is not a different kind of row: set it apart with spacing and weight, not a line above it.
- One page uses one content width. Sections, banners, and notices in Main share the same maximum width, so their edges line up.
- A wide screen gets its own composition, not a stretched version of the desktop one. When extra width would only lengthen rows or widen gaps, use it to show more at once: more columns of cards, lists side by side, or a detail beside its list. Each page decides at which width its wide composition starts and how far it may grow (its `V2Page` width). A design proposal shows its wide composition next to the desktop and mobile ones.
- Elements of the same kind keep one width and even spacing whatever their number: three tier targets do not stretch to fill a row, and a column of owned currencies is evenly spaced.
- Text from game data, such as an event title, keeps its own line breaks. Do not split a short title onto two lines to fill a layout.
- Inputs for values of one domain, such as skill levels or equipment slots, share one bordered field split by internal dividers, as in the scanner review. A hint below a field, such as the current value, sits in its own row so the fields stay aligned.
- A horizontal bar list with a label column and a value column lays all rows out on one shared grid: the label and value columns take the width of their widest content, and the bar takes all the remaining width. Do not reserve fixed-width label or value columns, which leave the bar short and a wide gap before short values.
- A cell or label that only some rows carry, such as the 메모리얼 로비 reward (one episode per student) or the 예정 mark on a date, does not take the outer edge of the row. It sits before the cells that every row fills, for example after the title or left of a flush-right date, so each row ends at a filled cell and the space of rows without it joins the row's flexible space instead of leaving an empty strip at the edge. The cells every row fills keep their positions, as the value-cell rule below requires.
- In a list of separate rows that show values, such as a schedule of amounts and balances or the evidence cells of a recommendation row, each value cell keeps the same position in every row at every width. A row without a value leaves that cell empty; do not move the other cells to close the gap. Reserve an action column's width in rows without an action too, so a row with a delete button lines up with one without.
- Mark the row that holds the Sensei's own student (내 학생) by highlighting the whole row with a faint fill and hairline ring, with a "내 학생 성장도" legend below the list, as in the student statistics growth chart. Do not add inline "내 학생" text or a separate marker on the bar.

## Motion

- Duration and easing tokens are defined in a plain `@theme` block:
  - `duration-v2-fast` (120ms): press, hover, toggle.
  - `duration-v2-base` (200ms): popover, expand and collapse.
  - `duration-v2-slow` (300ms): screen transition, sheet.
  - `ease-v2-enter` `cubic-bezier(0, 0, 0, 1)`: entering (decelerate).
  - `ease-v2-exit` `cubic-bezier(0.3, 0, 1, 1)`: leaving (accelerate).
  - `ease-v2-standard` `cubic-bezier(0.2, 0, 0, 1)`: movement within the screen.
- Exit is one step shorter than enter. For example, a popover enters with `base` and `enter`, and exits with `fast` and `exit`.
- Animate only `transform` and `opacity`, except hover and press feedback, which may also transition colors and filter.
- Every pressable element (button, link, row, chip, thumbnail) changes on hover and press over `duration-v2-fast` with `ease-v2-standard`. Hover never moves or resizes an element: no scale and no translate.
- An element whose look is an image or a solid fill (a thumbnail, a `primary` or `danger` button) lowers its opacity on hover. An unfilled control or row keeps its hover fill (`bg-v2-hover`, `bg-v2-filled-hover`) or text color change.
- Put the `v2-interaction-transition` utility (defined in `tailwind.css`) on the element whose style changes: the element itself, a `group-hover` child, or the pseudo-element that carries the hover fill (`before:v2-interaction-transition`). A link that underlines on hover keeps the underline and fades its color in (`underline decoration-transparent hover:decoration-current`), because an underline cannot fade in on its own.
- Put `transform` animation inside `motion-safe:`.
- Under `prefers-reduced-motion: reduce`, the v2 base and slow durations become 120ms, and only fades remain. The 1.x `mllg-*` keyframes and view transitions are unchanged and are not overridden.
- Motion belongs to the 2.0 components, not to pages.

## Directory rules

- `app/components/v2/primitives/`: shared low-level pieces.
- `app/components/v2/layout/`: shared layout pieces.
- `app/components/v2/layout/navigation/`: the shared 2.0 navigation shell and its menu catalog, icons, tutorial key, and banner.
- `app/components/v2/features/<domain>/`: domain UI reused across screens.
- 2.0 files must not import 1.x components (`~/components/primitives`, `~/components/features`, or the same locations through relative paths).
- Do not modify 1.x components to make them work with 2.0.

## Shared navigation shell

The root shell imports `NavigationBar` and `SiteBanner` from `app/components/v2/layout/navigation/`. The folder contains the expanded sidebar, rail, flyout, menu rows, account and notification popovers, search popup, mobile brand bar and bottom navigation, tutorial, and SiteBanner. The expanded sidebar hides the native scrollbar and overlays a draggable thumb without reserving layout width; the thumb updates on scroll, resize, and content changes and fades instantly for reduced-motion users. `navigation-menu.ts` remains the catalog used by the shell, `/more`, and the search API; moving it does not change its data or behavior.

The sidebar, rail, mobile brand bar, and bottom navigation use `bg-v2-nav`. Active navigation rows use `bg-v2-nav-active`; attention dots and count pills use `bg-v2-unread` with `text-v2-on-unread` for pill text, and account dots use `bg-v2-account-dot`. A group summary dot shows the attention color when any item in the group has one, and the account color otherwise. These navigation surfaces are flat, with no decorative border, shadow, blur, or sidebar width transition. The existing `--mobile-*` values and root content container remain unchanged.

SiteBanner uses a flat preset fill in every slot. Its red, green, blue, pink, and black pairs are the `bg-v2-banner-{preset}` and `text-v2-banner-{preset}-fg` tokens above. Their text contrast was measured in both themes and is at least 5.86:1. The shell uses `SenseiAvatar`, v2 `StudentPortrait`, `Switch`, `Skeleton`, `StatusNotice`, and `FeatureHint`; rail flyouts keep their side placement in the shell and use the v2 popover surface.

Two shell actions intentionally use the existing semantic text colors: account logout uses `text-v2-danger` without a filled background, and notification action links use underlined `text-v2-link`. On the popover surface, logout contrast measures 6.36:1 light and 6.12:1 dark; notification-link contrast measures 5.12:1 light and 9.77:1 dark. Route changes close the shell overlays; Escape closes them and returns focus to the trigger.

## Guard

`test/app/components/design-system-source-guard.test.ts` enforces these rules on:

- every `.ts`, `.tsx`, and `.css` file under `app/components/v2/`;
- every file listed in `migratedRouteFiles` in that test (migrated route files, relative to `app/`).

On those files, the guard rejects:

- imports of 1.x components, resolved by path, including relative paths that reach the same directories;
- Tailwind color utilities that are not `v2-` tokens: palette hues such as `red-500`, `white`, `black`, 1.x semantic colors such as `bg-card` and `text-muted-foreground`, and arbitrary color values;
- `duration-<number>` and arbitrary durations, `ease-linear`, `ease-in`, `ease-out`, `ease-in-out`, and arbitrary easings;
- hover variants of `scale`, `translate`, `rotate`, and `skew`;
- literal colors in CSS or inline styles (`#hex`, `oklch(`, `rgb(`, `hsl(`), literal millisecond or second durations, and `cubic-bezier(`.
- 1.x color variables, including through `var()` or the `prefix-(--name)` shorthand (for example `bg-[var(--card)]`, `bg-(--card)`, or `color: var(--muted-foreground)`). Only `v2-` tokens and non-color variables are allowed.

`transparent`, `current`, and `inherit` are allowed.

Exceptions go in `v2GuardExceptions` with a file, a pattern, and a reason. Add an entry only when a violation is intentional and cannot be expressed with a token.

To bring a migrated route under the guard, add its path (relative to `app/`) to `migratedRouteFiles`. The same rules then apply to it.

## Layout

Layout parts live in `app/components/v2/layout/`. A screen composes the regions it needs. Header, Toolbar, Main, and Aside are the regions. `V2Page` is the root.

```tsx
<V2Page width="reading" panelRequest={panelRequest} panelCloseRequest={panelCloseRequest} onPanelCloseRequestHandled={() => setPanelCloseRequest(null)}>
  <PageHeader back={{ title: "미래시", to: "/futures" }} title="하안 바다의 기억 (복각)" meta={<span>진행 중 · 10/08 ~ 10/22</span>} />
  <PageToolbar>
    <ScreenTabs items={tabs} />
  </PageToolbar>
  <PageMain>{/* the screen's content, including its loading, empty, and failure states */}</PageMain>
  <PageAside>{/* omit this element for a screen with no Aside */}</PageAside>
  <MobileActionBar links={links} panels={panels} />
</V2Page>
```

- DOM order is Header, Toolbar, Main, Aside. On side-by-side the Aside sits left of Main, placed by grid areas. The opt-in responsive screen navigation recipe below places Aside before Main so desktop navigation and related links precede the body in keyboard order.
- Omit `PageAside` and there is no Aside column and no reserved space.
- `PageAside revealAt="extra-wide"` keeps the page stacked-width (one column, no Aside) up to 96rem of `page-available` and shows the Aside beside Main from 96rem. It is for a wide data table that needs the full width more than a 16rem Aside: the student growth planner uses it, and shows the same links as `PageHeader` trailing buttons between 48rem and 96rem (`trailingClassName`). `MobileActionBar` still covers the stacked layout, so between 48rem and 96rem the page must place the Aside's content elsewhere.
- Side-by-side starts at 48rem of the `@container/page-available` content box (root.tsx). The Aside is 16rem below 64rem and 18rem from 64rem. `V2Page` measures its own width with ResizeObserver to know the mode for JavaScript behavior, such as where a panel body mounts.
- Header holds the back link, title, description (max-prose), and meta. It sits above Main with one group-gap of top padding and spans the full width, so the title x matches across recipes with and without an Aside.
- Toolbar is sticky on stacked layouts. A toolbar holding `ScreenTabs` is sticky on side-by-side layouts too, so the screen tabs stay in reach while a long screen scrolls. Any other toolbar pins on desktop only with `stickyOnDesktop`, which is for data tables.
- A pinned toolbar must stay on top of the page content and must not cover it. `PageToolbar` sets `--v2-toolbar-sticky-height` on the page layout to its height while it can pin (0 otherwise). Content that sticks inside a page offsets its `top` by `var(--v2-toolbar-sticky-height, 0px)`, and an in-page jump target offsets its `scroll-margin-top` the same way. Content whose own z-index is 20 or higher, such as sticky table header cells, sits in an `isolate` wrapper so it cannot paint over the toolbar.
- `MobileActionBar` is fixed at the bottom on stacked layouts and hidden on side-by-side. It lists link items, then panel entries. A screen that has its own bottom action bar hides it (for example, a review step) by its own state, and the stacked action bar then returns when that step ends.
- `PageHeader` takes an optional `trailing` block (for example, a quota summary). When it is passed, the block sits beside the title on `@min-[60rem]/page-available` and aligns to the top, and below the description otherwise. A page without `trailing` renders exactly as before.
- `PageHeader` takes `trailingClassName` for classes on the trailing wrapper, such as container-query `hidden`/`block` classes that show the trailing block only in a width range.
- `PageHeader` takes `titleHidden` to keep its title and meta in the screen-reader tree while visually hiding them.
- `PageHeader` takes `trailingInline` with `trailing` to keep a short action, such as a primary button, beside the heading at every width instead of below it under 60rem. The heading truncates before the action wraps. The `/@username` header uses it with `media` (`SenseiAvatar size="header"`).
- `V2Page` takes `toolbarSpan="full"` to put the toolbar on its own full-width row above the Aside and Main, so a toolbar shared by several screens (such as the event detail tabs) stays in place whether or not a screen has an Aside. It also adds a full-width notice row for `PageNotice`, which renders a page-level `StatusNotice` between the toolbar and the content. `PageNotice` has no area without `toolbarSpan="full"`.
- `PageHeader stackedOnly` hides the Header at 48rem and wider beside an Aside, and the page grid drops the header row so the Aside and the Toolbar start at the top. The page renders the same header first in `PageAside` with `PageAsideHeader`, which keeps the back link, media, title, and meta. The Aside then sticks at the content's top padding, level with the Toolbar. The student detail page uses it so its tabs and body are not pushed down by a header that only fills the Aside's width.

### Width rules

| `width` | Main | Root `data-page-max-width` |
|---|---|---|
| `reading` | At most 48rem (`max-w-3xl`), left aligned | `default` |
| `reading-columns` | As `reading`; from 90rem of `page-available`, a screen that wraps its content in `.v2-main-columns` gets its 48rem column and a 20–30rem right column beside it | `reading-columns` (root caps the page at 104rem) |
| `wide` | Fills the available width | `wide` (root caps the page at `max-w-screen-2xl`) |
| `full` | Fills the available width | `full` (passed through, no cap) |

### Behavior parts

- **ScreenTabs:** link mode (`link`, `linkState`) sets `aria-current="page"`. onClick mode (`onClick`) sets `aria-pressed`. A `disabled` tab does not navigate and shows `disabledReason` as `title` and visually hidden text. `hiddenStacked` hides a tab on stacked layouts. `label` shows a count.
- **Responsive screen navigation:** `ScreenNavigation` renders shared route items as a vertical link list inside Aside. `ScreenNavigationToolbar` adapts the same items to the existing horizontal `ScreenTabs` only while stacked. Both use the same `ScreenTabItem` meaning and item renderer. These are ordinary links with `aria-current`, not a tab widget; keyboard users follow normal Tab and Enter behavior.
- **PanelSheet:** on side-by-side the panel is in the Aside (collapsible, `defaultExpanded`). On stacked it opens a sheet when open. Program requests use `panelRequest={{ panelId, requestId }}`, with a new `requestId` per request. Close with `panelCloseRequest`, a number to increment, and `onPanelCloseRequestHandled`. A desktop request expands the panel, scrolls it fully into view, and highlights it without moving focus. A stacked request opens the sheet. A location change or a switch to side-by-side closes an open sheet. A disabled panel never opens a sheet, and its `MobileActionBar` trigger is disabled.
- **AsideLinks and MobileActionBar links:** `to` starting with `http` opens in a new window (`target="_blank"`, `rel="noopener noreferrer"`). `onClick` without `to` renders a button. `transition` (`forward`, `reverse`, `crossfade`) sets the screen transition for route navigation. `preventScrollReset` is passed to the router link.
- **AsideLinks:** `description` is optional; `badge` adds a tertiary marker before the arrow, and `disabledReason` renders a muted, non-interactive row with the reason as its secondary line.
- **PanelAction:** a text action in a panel header, beside the title. It does not change the header row height, so showing or hiding it never moves the panel. When an action hides itself after use (for example 초기화 once the filters are reset), move focus to the panel heading or the first control so keyboard focus is not lost.
- **MobileActionBar panels:** each `panelId` must match a `PanelSheet` in the same page's `PageAside`. The bar opens that panel's sheet.

### Responsive screen navigation (opt-in)

Use this recipe when a screen group needs vertical navigation on side-by-side layouts and the existing horizontal tabs on stacked layouts. Pass one `ScreenTabItem[]` to both navigation components.

```tsx
<V2Page width="wide">
  <PageHeader title="몰루로그 API" />
  <ScreenNavigationFocusScope>
    <ScreenNavigationToolbar items={items} />
    <PageAside>
      <ScreenNavigation items={items} />
      <AsideLinks items={historyLinks} />
    </PageAside>
  </ScreenNavigationFocusScope>
  <PageMain>{/* screen content */}</PageMain>
  <MobileActionBar links={mobileHistoryLinks} />
</V2Page>
```

- The page root and `V2Page` keep the existing 48rem page-container breakpoint. The Aside remains in server-rendered markup and the existing layout CSS hides it while stacked. `ScreenNavigationToolbar` keeps the same sticky mobile tabs and mounts `ScreenTabs` only while stacked, so its initial indicator measurement and active-item scroll run after it becomes visible.
- Keep the toolbar and Aside inside `ScreenNavigationFocusScope`. It adds no DOM wrapper; when a focused navigation item is replaced by its responsive counterpart, focus moves to the matching item with scroll prevention. Focus in the body or another control remains there, and initial layout measurement never moves focus.
- At 48rem and wider, `PageToolbar stackedOnly` hides both its toolbar and measurement sentinel. The opt-in page grid removes the toolbar row so Aside and Main start together below the Header. Other `PageToolbar` users retain their existing layout.
- The desktop navigation and history links precede Main in the DOM. On stacked layouts the Aside is hidden, so the existing toolbar tabs, Main, and bottom action bar retain their normal order.
- Server output initially includes both navigation forms because `V2Page` starts in stacked mode. CSS exposes only the form for the current container width before hydration; the first measurement then mounts or unmounts the toolbar tabs to match the same breakpoint. Resizing back to stacked remounts the existing `ScreenTabs` behavior.
- Active desktop links use an inset surface and semibold text; the inset surface remains on hover. Navigation items keep the shared link, disabled, state-button, label, and crossfade behavior. Use the recipe only on screens that need this responsive arrangement.

## Transitions

Route transitions and state transitions go through the helper in `screen-transition.ts`. Screens do not write transition code.

| Kind | Used by | Motion |
|---|---|---|
| `forward` | Entering a detail | New Main slides in from `translateX(3rem)` and fades in (`slow`, `enter`). The previous Main slides out to `translateX(-3rem)` and fades out (`base`, `exit`). |
| `reverse` | Going back | The mirror of forward. |
| `crossfade` | Same-tier tabs (link or onClick) | Main fades (`base`, `enter` in; `fast`, `exit` out). Header and Toolbar stay still. The tab indicator moves (`base`, `standard`). |

- For link tabs, the tab bar moves between routes only when `ScreenTabs` stays mounted across them. Put the tabs in a shared parent layout route. Otherwise the new route renders the bar in place, without the move.
- Browser back (POP) gets no 2.0 transition.
- The Sheet slides up (`slow`, `enter`) with a backdrop fade. It closes with `base`, `exit`.
- A panel body fades in and slides `translateY(-0.25rem)` (`base`, `enter`). Collapsing fades out (`fast`, `exit`). The chevron rotates. Height is not animated, so the blocks below move at once when a panel collapses.
- A panel or featured-content target highlight fades an overlay in and out over `slow` times 4.
- `prefers-reduced-motion: reduce` removes all translation and keeps the fades.
- Only `transform` and `opacity` animate. Animations use the v2 `duration-v2-*` and `ease-v2-*` tokens.

The helper sets `data-v2-transition` (`forward`, `reverse`, `crossfade`) on `<html>` during the transition:

- `getV2LinkTransitionProps(kind, onClick?)` spreads onto a React Router `Link`. Route navigation uses React Router's `viewTransition`. The attribute clears 400ms after the navigation commits, or 30s after arming if it never commits. Arming a newer transition cancels the older one's timers, so a stale timer never clears a newer kind.
- `runV2BackNavigation(navigateBack)` wraps the header back action (`PageHeader` `back.onClick`, for example `() => navigate(-1)`). It arms `reverse` and runs the router navigation. React Router owns that view transition, so the helper never calls `startViewTransition`. A browser POP that the back action did not start carries no kind.
- `runV2StateTransition(kind, update)` wraps an onClick state update (`crossfade`), applied synchronously inside the transition. It is the only direct `startViewTransition` call in the layout.

Without View Transition support or when the document is hidden, each helper updates at once.

## Recipes

Each recipe shows the parts that matter. Omit `PageAside` for a recipe with no Aside. The screen renders its own loading, empty, and failure states in Main (guideline 7).

### Hub and dashboard (wide, Aside on the left)

```tsx
<V2Page width="wide" panelRequest={panelRequest} panelCloseRequest={panelCloseRequest} onPanelCloseRequestHandled={() => setPanelCloseRequest(null)}>
  <PageHeader title="미래시" description="일본 서버를 기준으로 추정한 일정이라 추후 변경될 수 있어요" />
  <PageToolbar>
    <ScreenTabs
      items={[
        { key: "timeline", text: "타임라인", label: "24", Icon: CalendarDaysIcon, active: true, link: "/futures" },
        { key: "list", text: "목록", label: "24", Icon: ListBulletIcon, link: "/futures/list" },
        { key: "table", text: "일정표", Icon: TableCellsIcon, link: "/futures/table", hiddenStacked: true },
        { key: "past", text: "지난 일정", Icon: ClockIcon, disabled: true, disabledReason: "지난 일정은 준비 중입니다" },
      ]}
    />
  </PageToolbar>
  <PageMain>{/* items link to the detail with transition="forward" */}</PageMain>
  <PageAside>
    <PanelSheet panelId="filter" title="컨텐츠 필터" Icon={FunnelIcon} headerAction={filtersChanged ? <PanelAction variant="danger" onClick={clearFilters}>초기화</PanelAction> : null}>
      {/* filter controls */}
    </PanelSheet>
    <PanelSheet panelId="display" title="표시 설정" Icon={Cog6ToothIcon} collapsible>
      {/* display controls */}
    </PanelSheet>
    <AsideLinks items={[{ key: "calc", title: "픽업 확률 계산기", description: "천장까지 필요한 청휘석", Icon: CalculatorIcon, to: "/tools/calc" }]} />
  </PageAside>
  <MobileActionBar
    links={[{ key: "calc", title: "픽업 확률 계산기", shortTitle: "계산기", Icon: CalculatorIcon, to: "/tools/calc" }]}
    panels={[{ panelId: "filter", title: "컨텐츠 필터", shortTitle: "필터", Icon: FunnelIcon }]}
  />
</V2Page>
```

### Detail (reading, Aside on the left)

```tsx
<V2Page width="reading">
  <PageHeader back={{ title: "미래시", to: "/futures" }} title="하안 바다의 기억 (복각)" meta={<span>진행 중 · 이벤트</span>} />
  <PageToolbar>
    <ScreenTabs
      items={[
        { key: "overview", text: "개요", Icon: ClockIcon, active: true, link: "/events/1" },
        { key: "calc", text: "상성 계산기", Icon: CalculatorIcon, link: "/events/1?tab=calc" },
        { key: "flip", text: "카드 뒤집기", Icon: TableCellsIcon, disabled: true, disabledReason: "준비 중입니다" },
      ]}
    />
  </PageToolbar>
  <PageMain>{/* detail sections */}</PageMain>
  <PageAside>
    <AsideLinks items={[{ key: "notice", title: "이벤트 공지", Icon: BellIcon, to: "https://example.com/event" }]} />
  </PageAside>
</V2Page>
```

### Event detail tabs (wide, shared toolbar)

Every event detail tab uses `width="wide"` with `toolbarSpan="full"`, so the tabs and the content start at the same x on every tab.

- Section titles sit outside cards. Only a work unit (one shop item, one stage, one round, one goal) gets a `bg-v2-surface` card with `p-v2-tile-p`, and cards nest at most one level.
- Listed resources use `ResourceThumb` with `quantity` in a `gap-1` row. A resource that is the subject of its own design may keep that design.
- The shop grid keeps its tile, which mirrors the in-game shop: 2 columns on mobile and 4 from a 40rem container. From a 48rem container the currency tabs (`SectionTabs verticalWhenWide`) become a left column, as in the game.
- Student bonus pickers keep one card size in every view: 7 portrait-only columns on mobile, and more named columns as the page widens.
- Buttons have four roles: `primary` (solid blue, `bg-v2-accent-solid`) for the one main action on a screen, `secondary`, `danger`, and `link` for navigation.
- A data-error notice and its report action share one line: small tertiary text with an icon, and a `size="sm"` `Button` at the end of the line. Do not make the report action a full-width button, a card, or a row of its own.
- Cleared stages are grouped by type (스토리, 노말, 챌린지).
- Chips and number inputs are 28px.

### Form (reading, no Aside)

```tsx
<V2Page width="reading">
  <PageHeader back={{ title: "뒤로", onClick: () => navigate(-1) }} title="계산기" />
  <PageMain>
    <form className="flex flex-col gap-v2-block-gap rounded-lg bg-v2-surface p-v2-block-p">{/* fields */}</form>
  </PageMain>
</V2Page>
```

### Data table (wide, sticky toolbar on desktop)

```tsx
<V2Page width="wide">
  <PageHeader title="역대 추이" />
  <PageToolbar stickyOnDesktop>
    <ScreenTabs items={[{ key: "table", text: "표", Icon: TableCellsIcon, active: true, onClick: () => {} }]} />
  </PageToolbar>
  <PageMain>
    <table className="w-full rounded-lg bg-v2-surface text-sm">{/* numeric columns right-aligned with tabular-nums */}</table>
  </PageMain>
</V2Page>
```

## Not added yet

These tokens are not part of 2.0 yet. Add one only when a screen actually uses it:

- Text: inverse text.
- Interaction: primary action state.
- Status: info and neutral.
- Domain: limited and fes recruitment colors, a role-only palette, star-grade colors, and any other domain color.
- Reading density, a data visualization palette, and KPI size.
- Numeric: a numeric-only utility. `tabular-nums` covers it.
- Radius tokens. Keep the 1.x base radius (`rounded-md` to `rounded-lg`).

Do not add a token just because it would be useful later. Add it when a screen needs it.

## Parts added in the scanner migration (MLLG-124)

The scanner screen (`/scanner`) is the first 2.0 screen that uses these parts. Each lives in the folder shown.

- `primitives/ProgressBar`: a native `progress` with a status tone (`default`, `warning`, `danger`). Its visible value text belongs to the parent.
- `primitives/Checkbox`: a labeled native checkbox with the 2.0 focus ring.
- `primitives/NumberInput`: a numeric input at `min-h-v2-input-min` (28px). `compact` keeps the same 28px as a fixed minimum for grouped scanner review fields. The value is regular weight in `text-v2-fg-secondary`, so a grid of values stays lighter than its labels; the value segments of the growth planner match it. `warning` sets the subtle warning background, and the text keeps that color. Flow navigation props from `use-number-input-flow-navigation` spread onto it. The opt-in `grouped` variant is 28px high, takes `onValueChange`, and renders one clamped minimum/decrement/value/increment/maximum control; `showMin` and `showMax` control the endpoint buttons.
- `primitives/use-number-input-flow-navigation`: a copy of the 1.x hook for 2.0 code. The 1.x hook stays for the screens that still use it. `enterMovesDown` makes Enter move to the cell below. `tabMovesBetweenInputs` makes Tab and Shift+Tab go to the next and previous enabled, visible member of the flow in document order, skipping the step buttons between them; past either end the browser handles Tab. `tabScopeAttribute` names an attribute whose value splits the flow into parts; Tab then moves between members only within one part, and the browser handles Tab past a part's end, so the controls between parts stay reachable. The student growth planner uses both, with one part per student.
- `primitives/HintChip`: a short warning label whose detail opens in a `Popover`. Hover opens it and the pointer can move onto the panel, a touch toggles it on tap, and focus or Enter opens it from the keyboard. Do not place it inside a link. `variant="info"` shows only an ⓘ icon, and `variant="chip"` shows the label in an accent chip followed by an ⓘ icon, for a category whose meaning opens on demand (the 모집권 card's 선택권 / 확정권).
- `primitives/TooltipButton`: a button that shows a short text, such as an item's name, in a tooltip, for an image whose name is not written beside it (the student profile's interaction furniture). Hover opens it, a touch toggles it on tap, and keyboard focus opens it; Escape, an outside press, and losing focus close it. The tooltip renders in a portal, centered 8px above the button with an arrow, flips below when there is no room above, and stays 8px inside the viewport, so an `overflow-hidden` block does not clip it. The button has no `title`; its `label` is the accessible name. Its tooltip is the shared `TooltipBubble` (see the 더보기 migration below).
- `primitives/StatusNotice`: one status line with an icon and text. `danger` is announced as an alert, and `warning` and `neutral` as a status. Color is never the only signal.
- `primitives/Dialog`: a modal on Headless UI with the 2.0 backdrop, for a full-size image or a confirmation. `titleHidden` keeps the title as the accessible name only and floats the close button over the content's top-right corner, for an image that needs no caption. `size="fit"` sizes the panel to its content, for an image whose shape varies; the image then sets its own maximum size against the viewport.
- `layout/PageActionBar`: a bottom action bar for a step's primary and secondary actions. It floats as a capsule on `v2-floating-inverse` with `backdrop-blur-md` and a shadow, without a border, and keeps a gap from the bottom edge in both placements. From `sm` it is centered at the width of its content; below `sm` it spans the screen with a margin. `placement="sticky"` (the default) stays 1rem above the bottom of `PageMain` on desktop. `placement="fixed"` pins it on stacked layouts 0.75rem above the mobile navigation bar (`--mobile-nav-height`; 1rem above the viewport bottom from `lg`), inset from the screen edges, and the screen then adds bottom padding so the bar does not cover the last content. The summary is emphasized; `note` is a smaller secondary line after it on the same line from `sm`, and under it below `sm`. Actions in the bar are filled buttons (`secondary` for 취소 and other helper actions, never `text`). `expandActions` gives the actions their own row on mobile, with the last (primary) action filling the rest.
- `features/scanner/*`: the scanner's presentation parts. `ScannerQuota` (the quota block and its meter, with loading, error, exhausted, low, and normal states), `ScannerStepHeader` (the four-step indicator, its title line, and an optional action), `ScannerFileStatusList`, `ScannerJobList`, `ScannerEndBlock`, `ScannerCompletionSummary`, `ScannerFailureNotice` (a failed file during recognition: a danger icon and secondary text, with a divider above), and `ScannerJobStatusNotice` (a failed job status read: a transient failure offers a retry, a missing job offers only a new upload).
- `features/resources/ResourceThumb`: an item image with a labeled neutral placeholder when there is no image. Opt-in `quantity` adds a bottom-right quantity chip formatted by `resourceCountLabel` (K and M from 10,000, whole numbers from 100, otherwise at most one decimal place) and adds the exact quantity to the tooltip; `label` sets custom chip content instead. Tables and summaries show full digits, not chip abbreviations. Listed thumbnails sit in a `flex flex-wrap gap-1` row. `rarity` selects a rarity background (1–4), and `bare` removes the background for inline currency icons. `tooltip` shows the resource name on hover; image alt text keeps the name accessible. `size="card"` is a card's leading icon: 40px on a phone and 48px from `sm`. `tag` adds a short accent capsule inside the image's top-left corner that marks the resource itself, such as a box gacha prize; keep it to one short word.
- `features/students/StudentThumb`: the portrait with its favorite label. `onOpen` is optional: with it the thumbnail is a button for the quick panel, and without it the thumbnail is a non-interactive element with no button role and no focus. `showCaption={false}` hides the name below it for layouts that show the name beside the portrait. Opt-in `fluid` fills its grid cell, `captionPlacement="overlay"` puts the name and variant on the image at every width (pass `hideOverlayCaptionOnMobile` only when a dense mobile grid must hide the name below `md`), and `grayscaleWhenUnselected` grays out selectable unselected portraits.
- `features/students/StudentThumbList`: the list around student thumbnails, and the only place their spacing is defined. Every v2 student thumbnail list (the futures timeline and schedule, the scanner completion lists) renders its `li` items inside it instead of its own `ul`. `size="default"` goes with the 60px `StudentThumb`: 8px across and 12px down on mobile, 12px both ways from md. `size="large"` goes with the `large` thumbnail: 10px across and 12px down on mobile, so four students fit in one row of a 375px screen, and 12px across and 16px down from md.
- `primitives/SectionTabs`: an in-section, horizontally scrolling underline tab group. Each tab can show an `imageUrl` or custom `icon`, and uses `aria-pressed` to expose selection without changing the page's main screen. `verticalWhenWide` turns it into a left column of tabs from a 48rem container width; wrap the tabs and their content in an `@container` element and place them in a two-column grid, as the event shop does with its currency tabs.
- `features/events/ShopSection`: the existing boxed presentation stays the default. `variant="shop"` opts into the unboxed event-shop section with its 1.x `panel::event-shop-section::*` persistence keys and JSON boolean values. Set `storageKey` only when an existing non-shop key must be preserved exactly.
- Scanner completion lists use v2 `StudentThumb` cards without recruitment labels; clicking a student opens a popover with the detail-page link. Item completion uses v2 `ResourceThumb` with a quantity label and a popover for the full item name and exact quantity.
- `features/students/GrowthValueInput`: one number segment of a growth field box, as the 학생 성장 플래너 and `features/raid-records/PartyGrowthTable` (the growth table of a 총력전·대결전 기록 and a 공략/타임라인) show it. An empty value is no value, a typed value is clamped to the range, and `maxText` (such as "MAX") stands for the maximum while the field is not focused.
- `features/students/TierInput`: a growth-tier control. The visible face is "★n" up to 5, and the exclusive weapon icon with its level after 5 (the `GrowthTier` pattern), in a box with the `NumberInput` size, border, text weight and color, and warning background. Its button joins the `use-number-input-flow-navigation` flow and opens a v2 popover for tier selection. Tiers below the initial tier are disabled.
- `features/feedback/FeedbackSheet`: the v2 feedback sheet. It posts the same `/contact` request as the 1.x `FeatureFeedbackButton`. The 1.x button stays for the walkthrough timeline.

### Failure and status rules used by the scanner

- A failure (an expired upload, a failed recognition, a failed file, an unreadable result) uses `text-v2-danger` with an icon and a text label. Do not show an internal error code or a placeholder value for it.
- A value that needs confirmation uses `bg-v2-warning-subtle` as its background. Its text keeps the default color. In the student review, the background and the review-required filter use one predicate (`fieldNeedsReview`): an unconfirmed failure, a low-accuracy read, or a decreased value. Confirmed values matching the saved value use quieter text while retaining the same editable control.
- A step that is waiting shows its status line only. It has no progress bar until work has started.
- A step's live region is the title and status line, so a change is announced once.
- A job shows exactly one step body: the upload, waiting, review, unavailable result, completion, or terminal body. `getScannerStepBody` chooses it from the job state, so no two bodies render together.

### Exception: compact row actions in the student review

The student review's row actions ("인식 화면" and "반영 제외") have a subtle border and background so they read as controls beside the student's static name. The desktop table uses a compact `min-h-6` height; stacked student cards use `min-h-8`. Do not use the compact size for other controls. A single note above the review explains that numbers below inputs are saved values, shown only when the recognized value is lower. Mobile cards place each field-group heading above the values and join each group's 28px inputs in one bordered control, using the full card width. Equipment labels use each student's equipment names, and the ability group follows the game's `능력 개방` / `체력` / `공격력` / `치유력` names.

## Parts added in the 더보기 migration (MLLG-225)

The 더보기 screen (`/more`) is the first 2.0 screen that uses these parts and options.

- `primitives/Tooltip`: `TooltipBubble` is the tooltip's bubble on its own: the scrim, the arrow, the portal on the body, and the placement from `getTooltipPosition`. `prefer="below"` places it below the trigger and flips above when it does not fit, for a trigger at the top of the screen; the default stays above. `hiddenFromAssistiveTech` hides it from screen readers when the trigger already reads the same text through `aria-describedby`. `TooltipButton` renders its tooltip with it.
- `primitives/Tooltip` `useHoldTooltip`: a tooltip for a button that acts on a press, such as a toggle, where a tap must press the button. A mouse opens it on hover and keyboard focus opens it; a touch opens it only when held for 500ms, and the hold neither presses the button nor opens the browser's long-press menu. It stays 1.5s after the finger lifts. Escape, an outside press, and losing focus close it. Spread `triggerProps` and `triggerClassName` on the button, render a `TooltipBubble` with `open` and `triggerRef`, and keep the text in an `aria-describedby` description, since the bubble is not always open. Pass `showTitle={false}` to an `IconButton` that uses it, so the browser's title tooltip does not show over it.
- `primitives/IconButton`: `iconSize="md"` draws a 20px icon in the same 2rem button, for a screen-level control such as the display toggles in a title row. The default stays 16px. `showTitle={false}` drops the `title` for a button with its own tooltip.
- `primitives/Button`: the `danger-text` variant (see Button variants).
- `layout/PageHeader`: `readingWidth` caps the header at the main's 48rem on a `reading` page, so `trailing` lines up with the right edge of the main instead of the page.
- `features/comments/SenseiAvatar`: `size="account"` is 48px, for the 더보기 account summary.
- `media/HaloModeIcon`: `strokeWidth` sets the outline's line width (default 1.5), as heroicons' `strokeWidth`.
- `layout/navigation/mobile-navigation-tutorial`: `mobileNavigationSettingsPath` is the 하단 탭 고정 section (`/more#mobile-navigation-settings`) where the bottom-tab hint's 바꾸기 leads. `useMobileNavigationSettingsArrival` counts arrivals there; the section and the 3rd and 4th bottom tabs play the `v2-panel-highlight` overlay once per arrival. The bottom bar draws its overlay in a layer apart from the tabs, so a tab that a pin replaces does not replay it.
