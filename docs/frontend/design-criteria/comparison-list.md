# Comparison list

Screens where the user compares several options and picks one: top raid
parties against the user's own roster, builds, or strategies.

Active criteria: 4 of 6. Read the [design criteria](./README.md) for how these
are written and maintained.

## 1. Keep the comparative statistics visible

- **When**: a list of options the user compares to choose one.
- **Prefer**: show the statistics that drive the choice, such as adoption rate
  or the number of reference videos, on every list item.
- **Why**: an expand action on each item breaks the comparison; the user has to
  open every option to compare them.
- **Not when**: the value does not drive the choice, such as one-off detail or
  metadata. That can move to a detail view.
- **Example**: a party card shows its 채용률 and reference video count on the
  card, not behind an expand button.

## 2. Keep each option in one block

- **When**: each option is a composite, such as a six-student party with its
  scores and the user's readiness.
- **Prefer**: keep an option's composition, metrics, and status together in one
  scannable block.
- **Why**: splitting an option across a summary matrix and a separate detail
  box makes the eye travel between them, and the comparison falls apart.
- **Not when**: each option is one or two plain values; a table row already
  holds the whole option.
- **Example**: one card per party holds its six portraits, its statistics, and
  which students the user lacks; there is no shared "missing students" matrix
  with the selected party's detail below it.

## 3. Leave out domain defaults and self-evident structure

- **When**: an attribute is almost always the same in this domain, or a
  position already says what a label would.
- **Prefer**: leave the default out of the list surface and offer it on hover
  or in a detail view. Leave out labels the layout already makes plain. When
  one attribute per item remains, put it inside the thumbnail instead of on a
  line of its own.
- **Why**: low-information values repeated on every item bury the values that
  differ, and a lone attribute on its own line makes every row taller.
- **Not when**: the screen exists to view or edit that attribute, such as a
  growth planner or a student detail; or an empty slot has to say what goes in
  it, as in a party editor.
- **Example**: on raid parties, skill levels (usually maxed for a raid) move to
  hover, the front-four and back-two positions carry no `STRIKER` and
  `SPECIAL` headers, and the remaining tier sits inside the portrait.

## 4. Order a meta list by adoption

- **When**: a list of popular options shown against the user's own readiness.
- **Prefer**: order by adoption rate by default, and offer readiness or score as
  an optional sort.
- **Why**: users first read what the meta favors, then check where they stand.
- **Not when**: the user has explicitly asked for options ranked for their own
  account.
- **Example**: top raid parties appear in 채용률 order; ordering by the user's
  readiness is a sort option.
