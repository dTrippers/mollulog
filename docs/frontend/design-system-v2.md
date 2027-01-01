# Design system 2.0

Design system 2.0 (v2) is the shared visual language for screens migrated from the 1.x UI. This page records MolluLog's own contracts: token roles, screen design rules, domain terms, layout parts, and the guard. Exact values live in code; read the source for props and behavior.

**Theme baseline:** dark mode is MolluLog's primary theme. Previews and visual checks start in dark mode, and light mode is supported and checked alongside it.

## Naming

- Every 2.0 token and utility keeps the `v2-` prefix (`--v2-*`, `--color-v2-*`, `bg-v2-canvas`, `gap-v2-block-gap`, `duration-v2-base`).
- The cleanup step (MLLG-121) removes the prefix. Until then, do not drop it or reuse these names for 1.x values.

## Tokens

`app/tailwind.css` is the single source of truth for exact OKLCH, spacing, and motion values. Raw `--v2-*` variables live in `:root` (light) and `.dark` (dark); `@theme inline` exposes colors, and a plain `@theme` block holds density and motion tokens. Do not copy values into screens or docs.

### Surfaces

- Dark: `canvas` < `surface` < `inset`, each step brighter. `elevated` (dialogs) is brighter than `surface`, and `nav` is darker than `canvas`.
- Light: `surface` is the brightest, then `canvas`, then `inset`. Light is not a simple inversion of dark.
- Text tiers `fg`, `fg-secondary`, and `fg-tertiary` stay readable (4.5:1 or higher) on every surface; `fg-disabled` is exempt.
- Floating surfaces are translucent with `backdrop-blur-md`: `bg-v2-popover-surface` (popovers, menus, tooltips, the mobile action bar) in the page lightness, and `v2-floating-inverse` (`PageActionBar`, toasts) in the inverse lightness. Popovers and menus use `shadow-v2-popover` instead of a border.

### Status and domain colors

- `success`: confirmed or completed.
- `danger`: a failure, a calculated shortfall, or a destructive action. As an action, `danger` (filled `Button`) is destructive, and `danger-subtle` is a reversible clear, reset, or exclusion. Always pair it with a verb label, such as "초기화". Show the action only when there is something to clear.
- `warning`: ending soon, something the user will lose or cannot do, a restriction, or an uncertain shortfall.
- `perk`: a benefit, such as a free-recruit special case.
- Domain colors describe content, not state: `attr-red` 폭발/경장갑/스트라이커, `attr-yellow` 관통/중장갑, `attr-blue` 신비/특수장갑/스페셜, `attr-purple` 진동/탄력장갑, `attr-green` 분해/복합장갑, `attr-grey` 일반; `live`, `favorite`, `new`, `star` (growth tiers only), `relationship`, and `ap`. `attr-*` and `live` always carry a text label.
- `selected` (filter chip) is an interaction state, not a status color.
- Among recruitment labels, only `new` (신규) is colored. 한정 복각, 복각, and 배포 stay as `text-v2-on-media` text on the scrim.

### Density

- Controls stay compact: buttons use `min-h-v2-control-min` (32px; `size="sm"` 28px), and number and text inputs use `min-h-v2-input-min` (28px, the `ToggleChip` height). Do not inflate visible controls, chips, or rows to a 44px touch target.
- Space between elements is generous. When a block looks cramped, add space or quiet secondary elements; do not enlarge controls.

### Buttons and form primitives

- `primary` (`bg-v2-accent-solid`) is the one main action; `secondary`, `danger`, and `danger-subtle` follow their meaning.
- `text`, `link`, and `danger-text` show no boundary at rest. Use them only next to a label or field edge, never as a row's or panel's own action (되돌리기, 삭제, 저장); use a filled variant or `IconButton` there.
- Use the v2 `Select`, `Checkbox`, `Switch`, and `NumberInput`, not native controls. Render button-styled links with `v2ButtonClassName`.

### Numbers, dates, and resource calculations

- `tabular-nums` on every number, date, time, count, and remaining duration.
- Periods: `MM/DD ~ MM/DD`, or `MM/DD HH:mm ~ MM/DD HH:mm` with time. Past records: `YYYY/MM/DD`. Past periods: `YYYY/MM/DD ~ MM/DD`, with the end year only when it differs (`2023/12/26 ~ 2024/01/02`).
- Remaining time: `N일 남음` for a running period, `N일 후 시작` for a future one.
- Counts use a thousands separator (`1,234`). Chart axes show full digits (`50,000`), not `K` or `M`.
- A calculated shortfall shows the missing count with its unit in `danger` (`450개 부족`). A certain surplus shows `충분` in `success`. An estimated range that includes a shortfall while its central estimate does not shows `주의` in `warning`, never `충분`.

## Screen design rules

These rules come from the owner's reviews and apply to every v2 screen and every proposal for one. A designer who departs from a rule marks the departure with its reason for the owner to approve; an implementation does not depart without that approval. Do not stretch a rule past its scope. Criteria for one kind of screen are in [design criteria](./design-criteria/README.md).

### Keep what the current screen offers

- A redesign keeps every capability, label, link, and state the current screen offers. Removing, renaming, or moving one is an explicit proposal, never a silent change; lack of space means rearranging, not dropping.
- Where MolluLog mirrors the game, follow the in-game layout and notation: the shop grid, tier stars, the exclusive weapon icon, and terrain adaptation icons (`TerrainRanks`) instead of `SS` / `S` / `A` text.

### Sections and controls

- Each section or card has one role. Do not mix a read-only summary with the settings or actions that change it.
- A component offers at most two directly editable controls by default. With three or more, show the result and open the inputs from a sheet, modal, or edit mode.
- The primary task belongs in Main. Secondary content stays compact.

### Information and labels

- Show each fact once, with the fewest elements that carry it.
- Keep only information that helps a decision. A description, caption, hint, note, tag, or placeholder is an opt-in exception, not a default part of a title, section, field, or row.
- A label states exactly what it measures and follows the screen's subject and direction (on an AP screen, rewards bought with AP are not 예상 수급).
- A calculation that is not ready or failed shows that state, never `0` or `충분`.
- Copy is polite and neutral; avoid casual or judging words (갖고 있는, 키운다, 운).

### Domain terms

UI copy uses these terms for these game and product concepts. Keep in-game official names as the game writes them.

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

- Show game objects (students, items, currencies, bosses, exclusive weapons, terrain ranks) with their game images or icons, not plain text or generic icons.
- Wherever a student is identified, keep the variant (이격명) with the name. Never cover the face or outfit with an overlay or crop.
- Keep status, category, and count labels as text.

### Layout, surfaces, and motion

- Group with spacing, surface lightness steps, and shadow, not borders. Borders appear only on functional boundaries: inputs, tables, timelines, or a divider before a different kind of row.
- Floating surfaces use the translucent tokens with `backdrop-blur-md`.
- One page uses one content width.
- A wide screen gets its own composition (more columns, lists side by side, a detail beside its list), not a stretched single column.
- Hover and press use `duration-v2-fast` with `ease-v2-standard` and never scale or translate an element. Animate only `transform` and `opacity` (plus colors on hover). Under `prefers-reduced-motion: reduce`, only fades remain.

## Directory rules and guard

- `app/components/v2/primitives/`: low-level pieces. `layout/`: layout pieces. `layout/navigation/`: the navigation shell. `features/<domain>/`: domain UI reused across screens.
- 2.0 files never import 1.x components (`~/components/primitives`, `~/components/features`, or the same paths relatively), and 1.x components are not modified to work with 2.0.

`test/app/components/design-system-source-guard.test.ts` checks every file under `app/components/v2/` and every route listed in `migratedRouteFiles`. It rejects 1.x imports, non-`v2-` color utilities and variables, literal colors, durations, and easings, and hover scale, translate, rotate, or skew. Add an intentional, token-inexpressible violation to `v2GuardExceptions` with a file, a pattern, and a reason. Add a migrated route to `migratedRouteFiles`.

## Layout

`V2Page` is the root; a screen composes the regions it needs (Header, Toolbar, Main, Aside).

```tsx
<V2Page width="reading">
  <PageHeader back={{ title: "미래시", to: "/futures" }} title="하안 바다의 기억 (복각)" />
  <PageToolbar>
    <ScreenTabs items={tabs} />
  </PageToolbar>
  <PageMain>{/* content, including loading, empty, and failure states */}</PageMain>
  <PageAside>{/* omit for a screen with no Aside */}</PageAside>
  <MobileActionBar links={links} panels={panels} />
</V2Page>
```

| `width` | Main |
|---|---|
| `reading` | At most 48rem, left aligned |
| `reading-columns` | As `reading`; from 90rem, `.v2-main-columns` adds a 20–30rem right column |
| `wide` | Fills the available width, capped at `max-w-screen-2xl` |
| `full` | Fills the available width, uncapped |

- `PageAside` sits beside Main from 48rem of the `page-available` container; `revealAt="extra-wide"` delays it to 96rem for a wide table.
- On stacked layouts, each `PanelSheet` in the Aside opens as a sheet from `MobileActionBar`; each `panelId` matches between them.
- `ScreenTabs` switches same-tier screens; for link tabs that move smoothly, keep the tabs in a shared parent layout route.
- `PageHeader` takes `trailing` for a block beside the title, and `stackedOnly` to move the header into the Aside on side-by-side layouts.

### Transitions

Screens use the helpers in `screen-transition.ts` and write no transition code.

| Kind | Used by | Motion |
|---|---|---|
| `forward` | Entering a detail | New Main slides in from the right and fades in |
| `reverse` | Going back | The mirror of `forward` |
| `crossfade` | Same-tier tabs | Main fades; Header and Toolbar stay still |

### Shared domain parts

Read each source file for props and behavior before building a new part.

- `features/students/StudentThumb`: student portrait with name and variant caption.
- `features/students/StudentThumbList`: the only place student thumbnail spacing is defined.
- `features/resources/ResourceThumb`: item image with rarity background and quantity chip.
- `features/students/TierInput`: growth tier control (★ up to 5, then the exclusive weapon).
- `features/students/GrowthValueInput`: one number segment of a growth field.
- `features/students/StudentSelect`: single-student select for forms, with portrait, name and variant, a searchable list and a hidden input.
- `layout/PageActionBar`: floating bottom action bar for a step's actions.
- `primitives/HintChip`: short label whose detail opens in a popover.
- `primitives/TooltipButton`: image button that names itself in a tooltip.
- `primitives/StatusNotice`: one status line with an icon and text.
- `primitives/FormField`: label with a "필수" tag on required fields only, a hint under the label and error text, wired to its control with `required` and `aria-describedby`.
- `primitives/TextInput`: single-line text field that takes the props `FormField` passes.
- `primitives/TextArea`: multi-line text field with the same look and props.
- `primitives/Dialog`: modal for a full-size image or a confirmation.
- `primitives/SectionTabs`: in-section tabs, vertical on wide containers.
- `features/feedback/FeedbackSheet`: the v2 feedback sheet.
