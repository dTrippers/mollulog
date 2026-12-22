# Resource allocation

Screens where the user spreads a finite resource, such as AP, pyroxene, or a
currency, across targets or over a period: campaign planners, purchase
planners, and recruitment budgets.

Active criteria: 2 of 6. Read the [design criteria](./README.md) for how these
are written and maintained.

## 1. Lay a period out on one even time axis

- **When**: the screen shows how a resource is spent over a period.
- **Prefer**: unfold the plan along one axis in the smallest unit the user
  thinks in, usually one day per row or column, with every step the same size.
- **Why**: period totals hide the daily flow, and uneven groups (four days, then
  one, then two) make the segments impossible to compare.
- **Not when**: the period is too long for daily steps, such as a forecast over
  months; use weeks or event dates as the even unit.
- **Example**: a seven-day campaign shows seven equal day columns, not
  `12/14~17`, `12/18`, and `12/19~20`.

## 2. Label proportional visuals directly

- **When**: a finite resource is split between several uses.
- **Prefer**: show the split as a proportional or stacked bar, with each
  segment's name or icon attached to the segment itself.
- **Why**: numbers alone make the user work out the proportions, and a legend
  below the bar sends the eye back and forth between colors and names.
- **Not when**: there are only one or two uses, or the user only checks a single
  amount. A segment too narrow for its label connects to it on hover or with a
  leader line, not through a separate legend.
- **Example**: each segment of a day's AP bar carries the name or icon of its
  use, such as the Hard missions or the event stages, instead of a colored
  block keyed by a legend under the chart.
