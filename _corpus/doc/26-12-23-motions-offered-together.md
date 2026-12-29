+++
title = "Which actions a motion offers together: a design, 23 December"
updated = 2026-12-23
+++

# Which actions a motion offers together

> A design for the operator's approve before any build, from their word
> of 23 December, approving shape A of
> [the template design](https://corpus.pub/workshop/cella/stream/26-12-07-a-design-doc-says-how-a-coop-starts-from-a-template-it-adopts-in-one-motion):
> "I like the pattern where multiple actions are proposed in one
> motion, I think we need more of this in order to stop motions from
> being tedious." It reads where cella's flows ask for several motions
> that belong together, weighs how a form offers them as one and what a
> refusal at the close does to the rest, and ends in the increments
> that build it.

**Label: proposed** ([labels](architecture/labels.md)): not yet ruled,
and nothing here is built. It adds no concept: a motion already carries
several actions, each its action `n`, written, judged and carried out
in order at its close by membership-motion
([its roll](../../apps/org/grafts/membership-motion/index.md#handlers-of-the-roll)),
each effect citing the close and its `n`.

**In short.** A motion carries many actions today, and the guards of a
seat already read a circle or a role an earlier action of the same
motion makes. Three guards do not, so a role cannot take its mandates,
nor a circle its enables, nor an install its place in the layout, in
the motion that makes it. The design lets those guards read the
motion's earlier actions as the seat's do, lets the forms that propose
a role, a circle, an install and an admission offer their companions
as further actions of the same motion, declared by the graft serving
each form, and keeps every action judged and carried out alone, but
that a companion offered with an action is forgone with it.

## What a motion does with several actions today

| When | What happens | Where |
|---|---|---|
| proposal | all or nothing: the motion and every action are inserted in one write, and one action a guard refuses refuses the proposal | [motion's actions](../../apps/org/feats/motion/index.md#commands), `propose` |
| proposal | its procedure is the one of its actions' requirements as strict as all the others; where none is, as consent beside a majority, it is refused | [requirements](../../apps/org/feats/motion/index.md#requirements) |
| proposal | its circle holds the collective mandate for every action's power (`motion.empowers`) and may decide about each (`motion.decides`) | [motion](../../apps/org/feats/motion/index.md) |
| once a stance is given | no action is added or changed | the motion feat's triggers |
| close | each action alone, in the order proposed: one refused is rolled back to its savepoint and forgone with its reason, the motion stays passed, and the rest stand | `carried` |
| close | a required effect refused forgoes its cause, as a subscription under the statutes' minimum forgoes the admission | [required effects](../../apps/org/core/notary/index.md#required-effects) |
| after | the motion's Effects tab and the log list each effect after the close, by the motion and `n` it cites | `effects`, `cella.follow` |

The settings pages already gather changes into one motion: the changes
to propose, a basket for each circle that decides, carry a coop's
particulars, its layout, a circle's shown groups, hidden items and
enabled features, its rules and its roles' terms as one motion
([settings](../../apps/org/core/libs/ui/index.md#settings),
membership-motion's `basket`).

## Where several motions belong together

Read from the code and the e2e scenarios. "Refused" is the guard that
refuses the companion at the proposal today.

| Flow | Motions now | Motions designed | What refuses it in one today |
|---|---|---|---|
| **A role with its mandates and holder**: make Design's lead, grant it `manage-project`, seat Chloé in it | 2: the role and its seat (`role`, `seat`), then the grant (`policy`, mandate) | 1 | `circle_policy.mandate_flaw`: `no role design-lead`, read from the roles there are, not the motion's |
| **A circle with its collective mandates** | 2: create and seat (`circle`, `seat`), then the grant (`policy` naming `{circle: …}`) | 1 | the same: `no circle design` |
| **A circle with its enables**: create Design, enable projects in it (`bundle`) | 1 and N direct writes by its lead, or 2 where it has no lead | 1 | `circle.enable_flaw`: `no circle design` |
| **An install with its place**: install `expense`, place it in the layout, enable it in Web and Finance, grant finance `approve-expense` | 2: `install-feat` (and the mandates, which ride today), then `arrange-features` and an `enable-feature` per circle | 1 | `circle.listing_flaw` and `circle.enable_flaw`: the feature is not installed yet |
| **A membership with its seat**: admit Ana and seat her in Brand | 2 from the forms: the member page's `put` proposes one admission, the circle page's one seat | 1, where the assembly may decide who sits in Brand | none: the guards allow it; no form offers it |
| **One power to several circles** (Lanterne's `m-2026-018`, ten grants of `arrange-features`) | 1 by the New form, each grant typed in full | 1, the grant form naming several grantees | none |
| a handover, a document with its rules, a circle with its seats | 1 each already (`role-seat`, `m-2026-007`, `bundle`) | 1 | none |
| a mandate to a circle, then that circle's grant onward to a role (`grant`) | 2 | 2: each is decided by its own circle, the second under the mandate the first makes | not one motion: one motion goes to one circle |

The seat's guards already read forward: a seat names a circle there is
or one an earlier `circle` action creates, and a role one an earlier
`role` action makes (`membership_motion.circle_asks`, `role_asks`), and
a role's id is minted past the ids the motion's earlier actions take.
At the close each action's guard reads the state the actions before it
left, so a forward reference settles once its maker has.

## How a form offers them together

A form proposing an action, its **lead**, draws its **companions**
below its own fields: further actions of the same motion, each still
its own action with its own `n`, written, judged and carried out as
today, and logged as an effect citing the motion and its `n`. The
server makes the actions from the fields posted, as the basket does,
never taking an action the client names. A companion is offered only
where the motion's circle may decide it and holds its power; where it
asks a procedure none of the others meets, the form says so and leaves
it to a motion of its own. Where the reader may make a companion
directly ([the direct-writes stream](https://corpus.pub/workshop/cella/stream/26-12-23-every-form-of-a-command-a-motion-carries-makes-it-directly-where-no-rule-gates-it)),
it is made directly, unless it names what the motion makes.

| Lead (form) | Companions it offers | Graft serving the form |
|---|---|---|
| Add a role… (circle's Roles) | its mandates (power, cap, scope); a holder | membership-motion |
| a `circle` action (New motion) | seats, its lead; features to enable; collective mandates | membership-motion |
| an `install-feat` action (New motion) | its place in the layout; circles enabling it; mandates for the powers it registers | membership-motion |
| admit (member page's `put`) | a seat in a circle, with a role | membership-motion |
| grant a mandate (circle page's Propose…) | the same grant to further grantees | motion |

Who declares which lead offers which companions is the fork:

| | (a) The slices declare (recommended) | (b) The coop declares | (c) Nothing is declared |
|---|---|---|---|
| **How** | the graft serving a form lists its companions as data beside the form's fields, `offers`, each a kind `motion.carries` registers | a rule adopted by motion names, per kind, the kinds offered with it | the basket gathers every proposing form, not only the settings pages, and what it would make is choosable by the next form |
| **Cost now** | one `offers` per form; the registry refuses an offered kind no slice registers; a section per form | a rule kind and its flaw, a settings page for it, every form reading it as it draws | every proposing form joins the basket; a role, circle or install in the basket shown as a choice in later forms |
| **Cost later** | a new pairing is a code change | each coop maintains its own offers, and must vote to make voting less tedious | none, but nothing prompts the companion; the reader must know it |
| **Concepts** | none: a form's fields, a motion's actions | a rule kind | none: the basket |
| **Sealing** | the graft serving the form already joins the feats its companions belong to | the same, read at run time | the same |

**Recommendation: (a)**. Every form named sits in a graft that already
names both ends; what a role needs to act is the same in every coop; and
the basket stays what it is, the changes to propose across the settings
pages, which a form's lead and companions can join as one change where
the reader goes on to another page. A coop's own list of actions is a
template's to say ([the template design](https://corpus.pub/workshop/cella/stream/26-12-07-a-design-doc-says-how-a-coop-starts-from-a-template-it-adopts-in-one-motion),
shape A): a template is many actions named, an offer a few drawn by
one form, both carried as one motion's actions.

## A refusal at the close

A companion's guard may refuse at the close what it allowed at the
proposal: a cap wider than its parent's since, a seat's member
suspended since, an admission forgone by its subscription. What the
refusal does to the rest:

| | (1) Each alone, as built | (2) All or none | (3) A companion goes with its lead (recommended) |
|---|---|---|---|
| **Rule** | a refused action is forgone; the rest stand | one refused action forgoes every effect of the close; the motion stays passed and carries nothing | each alone, but that a companion is forgone with the lead it was offered with; a companion refused leaves its lead |
| **A role's make forgone** | its mandates and seat fall by their own guards (`no role`) | all fall | all fall |
| **An admission forgone** | the seat in Brand stands: Ana, invited, sits there unadmitted | all fall | the seat falls with it |
| **One of three mandates forgone** | the role stands with two | the role and all three fall | the role stands with two |
| **A template's 95 actions, one stale** | 94 stand | none stands | 94 stand: a template's actions offer no companions |
| **Cost** | none | the close rolls back to before its first effect; [trust's three kinds of action](trust.md#three-kinds-of-action) and the effects and fold scenarios rewritten | one column on `motion.action`, `with`, the lead's `n`; `carried` forgoes an action whose lead was forgone, its reason naming the lead, as a required effect forgoes its cause |
| **New concept** | none | none, but a passed motion that decides nothing | none: a requirement between two actions of one motion |

**Recommendation: (3)**. Most companions already fall with their lead
by their own guards; the one that does not, a seat beside a forgone
admission, is a state the members never voted for, and (3) keeps it out
for one column. A companion refused still leaves its lead, as members
expect of a role with one cap gone wrong, and the page names the forgone
action with its reason and what would fix it, as it does today. (2)
would let one stale action sink a template.

## The increments

Each a lane's day, in order; the first alone already lets the New form
carry a role with its mandates.

| # | Increment | Done when |
|---|---|---|
| 1 | **Forward references.** `motion.carries` gains `makes`, the grantee kind and the argument naming what an action makes (`role`, `circle`); `motion.circle_asks` reads a mandate's role or circle made by an earlier action as one there is, as `membership_motion.circle_asks` does for a seat; membership-motion's `arrange_asks` reads a circle its earlier `circle` action creates and a feature its earlier `install-feat` installs | an e2e scenario makes a role, grants it a mandate and seats its holder in one motion, and creates a circle, installs a feat and enables it there in another, each settling in order |
| 2 | **`with`, a companion goes with its lead.** `motion.action.with`; `carried` forgoes an action whose lead was forgone, naming it; the motion's page shows each companion under its lead | an e2e scenario forgoes an admission and its companion seat, and keeps a role whose one mandate is forgone |
| 3 | **A role's companions.** `offers` declared beside the form's fields, the registry refusing an unregistered kind; Add a role… offers mandates and a holder | a browser test proposes a role with two mandates and a holder as one motion, its Effects tab listing four settled |
| 4 | **A circle's and an install's companions.** The New form's `circle` and `install-feat` actions offer seats, enables, mandates and a place in the layout | a browser test creates a circle with its lead and two enables as one motion |
| 5 | **An admission's seat, a grant's grantees.** The member page's admit offers a seat; the circle page's grant names several grantees | a browser test admits a member and seats them in a working circle as one motion |

Each lands docs first, in the present tense, its hunk in the docs of
the slice it changes: the motion feat's `motion.carries` and `carried`,
membership-motion's guards and shell, the UI core's forms.

## Sources

- The motion feat ([index](../../apps/org/feats/motion/index.md)):
  its actions, requirements, `motion.carries`, the circles' guards
  (`010-circle.sql`), `017-forgone.sql`.
- membership-motion ([index](../../apps/org/grafts/membership-motion/index.md)):
  `carried`, `circle_asks` (`011-active.sql`), `role_asks`,
  `arrange_asks` (`006-seats.sql`), `basket`, the forms in `Roles.svelte`
  and `Features.svelte`.
- Core circle ([index](../../apps/org/core/feats/circle/index.md)):
  `role.make`, `create`, installing, features, `circle.enable_flaw`
  (`014-enabled.sql`), `circle.listing_flaw` (`012-features.sql`);
  circle-policy's `mandate_flaw`; the notary's required effects.
- The e2e scenarios: `bundle`, `role-seat`, `grant`, `governance`,
  `admission`, `capital`, `effects`, `fold`, `amend`, `basket`; and
  Lanterne's `motion.toml`, whose founding motion carries 95 actions.
- The streams on what a motion carries:
  [direct writes where no rule gates](https://corpus.pub/workshop/cella/stream/26-12-23-every-form-of-a-command-a-motion-carries-makes-it-directly-where-no-rule-gates-it),
  [each end judged by the motion's circle's mandate](https://corpus.pub/workshop/cella/stream/26-12-23-each-end-an-op-a-motion-carries-out-binds-is-judged-by-the-motion-s-circle-s-mandate),
  whose core guard would judge each companion as any action, and
  [a motion's own options](https://corpus.pub/workshop/cella/stream/26-12-12-a-motion-carries-its-own-options-counted-by-its-circle-s-ranked-method-and-mandates-are-set-on-the-settings-page),
  whose options are alternatives, never companions: a motion of
  options carries one of them, and companions ride with an action.
