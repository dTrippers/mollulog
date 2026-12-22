# Design criteria

Design judgments for MolluLog's v2 screens live in three tiers. Load only what
the screen in front of you needs.

| Tier | Where | Applies to |
| --- | --- | --- |
| Essential rules | [Screen design rules](../design-system-v2.md#screen-design-rules) in `design-system-v2.md` | Every v2 screen and every proposal for one. Breaking one is a defect unless the owner approves the departure. |
| Context-specific criteria | One file per screen archetype in this directory | Only screens of that archetype. Read the matching file; skip the others. |
| Screen-local decisions | The screen's pull request or design handoff | That screen only. Never generalized into this directory. |

## Archetypes

- [Comparison list](./comparison-list.md): the user compares several options,
  such as raid parties or builds, and picks one.
- [Resource allocation](./resource-allocation.md): the user spreads a finite
  resource, such as AP or pyroxene, across targets or over a period.

A screen can match more than one archetype; read each matching file. A screen
that matches none uses the essential rules alone.

## How a criterion is written

Each criterion has four parts and one short example:

- **When**: the situation that triggers it.
- **Prefer**: what to do.
- **Why**: the user problem it prevents.
- **Not when**: the boundary where it stops applying.

A criterion binds screens of its archetype the way an essential rule binds
every screen: a proposal that departs from one marks the departure with its
reason.

## Keeping the criteria lean

An archetype file holds **at most six active criteria**. A new observation is
checked against the existing rules and criteria before anything is added, in
this order:

1. **Reinforce**: it is already covered. Add at most one example to the
   existing rule or criterion, or nothing.
2. **Merge**: it and an existing item are cases of one broader principle.
   Rewrite them as that principle.
3. **Refine**: it marks where an existing item stops applying. Sharpen that
   item's "Not when".
4. **Add**: it is genuinely new and the file is under its cap. When the file is
   full, merge or retire an item first.

An observation that holds for every kind of screen goes to the essential rules
instead, merged into the rule it sharpens. A criterion is added only after the
owner approves its wording, and only when it held on more than one screen or
the owner confirmed that it applies generally.

## Two-stage design

A design proposal is made in two stages, so structural mistakes are caught
before any layout is drawn.

1. **Stage 1: written placement spec.** Before drawing, the designer writes down the
   screen's subject and the user's primary decision; where each piece of data
   goes (first screen, hover or detail, edit sheet or modal, or omitted) and
   why; the sections, each with its single role and its editable controls; the
   primary axis and any directly labelled visualization; and the section titles
   and metric labels.
2. **Structural gate.** Between the stages, the spec is checked against the essential rules and the
   matching archetype criteria: one role per section, at most two editable
   controls per component, titles and labels that match the screen's subject
   and direction, domain defaults and derived labels left out. A spec that
   fails goes back before any layout is drawn.
3. **Stage 2: visual layout.** The designer draws the screen from the checked spec. The
   drawing does not bring back what the spec left out: an omitted label, a
   nested card, or an unfolded control.
