+++
title = "How a coop starts from a template it adopts in one motion: a design, 22 December"
updated = 2026-12-23
+++

# How a coop starts from a template it adopts in one motion

> A design for the operator's review before any build, answering their
> word of 7 Dec on the dash decision `cella-human-only-commands`: "this
> should be a userland question, all set by coop policy. We will likely
> need some kind of 'template' system to allow coops to bootstrap a sane
> config without voting for days." It folds in two open dash decisions,
> `cella-install-run-authority` and `cella-install-upgrade-policy`, as
> what the default template says. It weighs three shapes against
> [policies](architecture.md#policies), [legal forms](forms.md),
> [installing](../../apps/org/core/feats/circle/index.md#installing),
> [human-only commands](architecture.md#human-only-commands),
> [who may run it](architecture.md#who-may-run-it),
> [the first entry](trust.md#one-server) and the install memo
> ([26-12-07-install-model](26-12-07-install-model.md)), and proposes a
> docs diff it does not apply. Its reviewable page is
> [26-12-07-templates.html](26-12-07-templates.html), beside it, and on
claude.ai at <https://claude.ai/artifact/W2hPZHgNcEqYi1Jsqdkx1X>.

**In short.** Most of a template exists already. A motion carries an
ordered list of actions (`motion.carries`, 26 kinds), a policy action
may take a legal form's default (`takes`), and the register says of
each default whether a coop took it, left it, or holds it at an old
wording (`policy.standing`). Lanterne's founding motion is a template
written by hand: 95 actions, 40 of them taking `scop-sarl-fr`'s
defaults. What is missing is a **name for the list**, so cella can
offer it, a coop can adopt it in one motion, and anyone can see later
where the coop departed from it. The recommendation is **shape A, a
template is a motion's actions, named**: a versioned list of actions
cella offers beside each legal form, which prefills one ordinary
motion; every action is written, guarded and folded as today, and a
template adds no command, no guard and no entry kind of its own.

```mermaid
flowchart BT
  J["jurisdiction<br/>cella.jurisdiction"] --> F["legal form<br/>policy.form: the law's defaults"]
  F --> T["template<br/>a named list of motion actions"]
  T --> M["one motion<br/>its actions prefilled"]
  M --> E["one entry per action<br/>as every motion's carry-out"]
  L["language<br/>a person's"] -.-> M
```

## What a template holds

A template is everything a new coop would otherwise vote on for days,
as motion actions of the kinds that exist:

| Part | Action kind | Lanterne's founding has it as |
|---|---|---|
| procedures | `policy` (procedure), taking the form's | 6 actions taking `scop-sarl-fr:*` |
| mandates | `policy` (mandate), each granted to a circle or a role | most of its 95 actions, 40 taking a default |
| rules: human-only commands, open books, disclosure | `policy` (rule) | 5 human-only rules, Lanterne's own |
| installs | `install-feat` | `circle.toml`'s `[install]`, carried state |
| circles and roles | `circle`, `role`, `seat-role` | `circle.toml`, carried state |
| layout and enabling | `arrange-features`, `show-group`, `enable-feature` | `circle.toml`'s `[layout]`, `[[enable]]` |
| upgrade policy, install authority | `policy` (rule, mandate) | not yet: the two folded decisions |

What it never holds: people, seats of named people, support mandates
(each names an outside person, [support
mandates](../../apps/org/core/grafts/circle-person/index.md#support-mandates)),
amounts a coop must choose itself (the capital's terms, its own
rule, read by the account feat), and anything that is not a motion action:
no setting, no data.

**No classes.** A template grants no power to a class, every person,
every member or every employee as such, and carries no right: each
power it gives is a mandate on a circle or a role, as the mandates
design, version 4, has every power come from one (proposed in the
stream `26-12-21-the-architecture-page-says-how-every-power-comes-from-a-mandate-and-the-law-s-are-issued-by-its-jurisdiction-pack`,
ruled on 23 Dec):

| Who holds it | By | Judged by |
|---|---|---|
| a member | a mandate on the member role in the root circle | membership's standing on the day, a member's seat there being their active membership |
| an employee, over their own records | a mandate scoped to the holder (`{scope: holder}`) on a working circle's participant role | the seat their employment gives there, and the record being their own |
| a person, beyond leaving | no template: `person`, the one seatless grantee, holds only the law's powers over one's own data that outlast leaving, which the jurisdiction pack issues as legal mandates | the law, as the pack dates it |

**The root circle** is cella's privileged, built-in circle, every
coop's one, made by its founding; what a coop calls it, an assembly or
a general meeting, is its display name, set at its founding. A
template's grants and rules at the top name the root circle, never a
display name.

**Versioned and published.** A template is offered by cella in a
release, as a form is: `<form>:<name>`, a version, a title, its form,
its actions in order, and the BLAKE3 of the list as canonical JSON. A
template names exactly one form, so one country; it holds only actions
whose policies each take a default of that form. A release that
changes a template offers a new version and changes no coop.

**Three axes, kept apart.** Jurisdiction picks the forms; a form has
one or more templates; language is a person's and the org's, never the
template's. A template's legal wordings are its form's; its friendly
wordings and titles are messages, translated as every slice's are once
the language stream lands. Formats follow the person. So a French
SCOP reading cella in English is `scop-sarl-fr:worker` and the `en`
messages, never an "English SCOP template".

## Adopting at the founding

```mermaid
sequenceDiagram
  participant F as founders
  participant S as scope:found (check first)
  participant L as log
  F->>F: pick a form, then its template
  F->>F: strike or change actions, all decide by consent
  F->>S: founding motion names the template and version
  S->>S: guard: form offered, policies take its defaults,<br/>template is the form's, each action sound
  S->>L: entry 1: the founding, its rows carried
```

The founding (`membership-motion:scope:found`) is the one write with
no power: it declares `first`, and its guard holds it to an empty log,
an offered form, a root that decides by a policy in force, and every
founder seated with a vote ([trust](trust.md#one-server)). A template
changes none of that; it gives the founding motion its actions:

| | Today | With a template |
|---|---|---|
| Who adopts it | the founders, deciding the founding motion with a stance each | the same; no one else exists yet |
| What the founding motion carries | actions written by hand (Lanterne's fixture) | the template's actions, struck or edited by the founders before they decide |
| What the founding entry names | the form | the form, and the template and version it started from |
| What its guard adds | none | the template is offered and is the form's; nothing else, since each action is already judged as the founding writes its rows |
| Installs and circles | carried state, outside any action | the same rows, written by the founding from the template's actions |

The bootstrap problem has one edge: a later motion's actions are
checked at proposal against the collective mandates the circle holds,
and at founding it holds none until the founding's own policies are in.
The founding already settles that by writing everything in one write
under `first`. A template adopted **later** meets no such edge: a coop
that took its form's defaults holds `adopt-policy`, `install-feats`,
`create-circle` and `amend-circle` in its root circle, so every action of
a template is proposable there; one that left one of them adopts it
again first, and the proposal's refusal says so.

## Adopting later, and what the log records

```mermaid
flowchart LR
  P["propose from template<br/>expand against today's state"] --> D["the motion's actions<br/>done ones dropped, replaces filled"]
  D --> V["vote by the procedure<br/>the chain asks"]
  V --> C["carry out, in order"]
  C --> E1["entry: motion:policy:adopt<br/>takes, template"]
  C --> E2["entry: circle:circle:install"]
  C --> E3["entry: circle:circle:create"]
```

Proposing from a template **expands** it against the coop's state: an
action already in force is dropped (a policy taking the same default at
the same wording, a feat installed, a circle of that id), a policy that
would replace one of the coop's names it in `replaces`, and the rest is
kept in order. The expansion is the motion: members amend it as any
motion, and the motion records the template, its version and the hash
of what it was offered. Its procedure is what its actions' mandate
chains ask, as always: a template replacing a protected policy is
decided by the extraordinary assembly.

**An adoption reads as one grouped change.** Every action a motion
carries cites it: each is listed in `motion.cites` by
`motion.register_cite`, its payload naming the motion, and settles only
once that motion has passed ([the motion
feat](../../apps/org/feats/motion/index.md)). The motion's own entry
names the template, its version and the hash of what it was offered.
So the log already holds the grouping: the motion's entry and every
entry citing it, in order, are the adoption, and the coop's pages show
them as one grouped change, the motion's page listing beneath it each
action as carried out. That grouped view is how a reader sees an
adoption, at the founding or later; it needs no new entry kind and no
mechanism beyond the cite the code has.

```mermaid
flowchart TB
  M["entry: the motion, closed and passed<br/>names template, version, hash"]
  M --- A1["entry: motion:policy:adopt<br/>cites the motion"]
  M --- A2["entry: circle:circle:install<br/>cites the motion"]
  M --- A3["entry: circle:circle:create<br/>cites the motion"]
```

| Shape | Entries per adoption | A reader of the log sees |
|---|---|---|
| A: a motion's actions | one per action, as today; the motion's own names the template | one grouped change, the motion and every entry citing it, each write under its own power and guard |
| B: the form grows | the same as A | the same, but "from the form" for practice and law alike |
| C: one command | one, `circle:template:adopt`, its fold expanding it | one line; what it did only by folding |

## Diverging

```mermaid
stateDiagram-v2
  [*] --> taken: motion adopts it
  taken --> updated: cella offers a new version
  updated --> taken: motion takes the new wording
  taken --> left: motion replaces or ends it
  left --> taken: motion takes it again
  [*] --> notTaken: struck before the vote
```

The register already says each **default's** standing in a circle:
taken, updated, left or not taken ([forms](forms.md#defaults)). Under
A, a template's policy items are defaults: the ones that state law are
the form's, and the practice it adds (the human-only rules, the upgrade
policy, the install mandate) becomes defaults of the form too, marked
"cella" as `propose` and `read` are. So every policy a template carries
has a standing, and the circle's page, the motion's page and the
statutes' departures list say where a coop left it, with no new
machinery.

Structural items, installs, circles, roles and the layout, have no
standing: once carried out they are the coop's state, and a later
change is a motion like any other. A coop's page can still show "from
`scop-sarl-fr:worker` v2" beside each, read from the action's entry.

A new version of a template changes nothing in a coop. Its new policy
wordings show as **updated**, exactly as a form's update does today;
its new structural items show as offered, and a motion proposed from
the new version expands to only what the coop lacks.

## The three shapes

### A. A template is a motion's actions, named (recommended)

Kept by the motion feat, which is `builtin` and already owns
`motion.carries`: `motion.template` (id, form, version, title, hash) and
`motion.template_action` (template, position, kind, args), offered by
migration (`motion.offer_template`) as forms are by `policy.offer`. Its
actions name kinds by their string, as a fixture's `[[motion.action]]`
does: data, never an import, so sealing holds. Proposing from a
template is a motion with one more column. Its policy items take
defaults; the defaults it needs that are cella's practice join the form.

### B. The legal form grows into the template

`policy.default` gains the structural kinds: installs, circles, roles,
layout. One concept, one standing table. But the register is a core
feat that knows no feat, and installs and circles are core circle's:
naming them from `policy` is a core feat using another, which
`feat-check` refuses, so it needs the circle-policy graft to own the
structural half. And it fuses law with practice: one form, one shape,
so a five-person SCOP and a fifty-person one start alike.

### C. A template is a module, adopted by one command

A reverse-DNS module (`coop.civitas.scop-worker`), signed by its
publisher, adopted by `circle:template:adopt`, one entry whose fold
expands it. Federations could publish their own. But one command
writing policy, circle and install rows breaks **writes stay home**
unless it calls each slice's published write, and then it is A with an
opaque wrapper; the guards of thirty actions run inside one; a replay
needs every version of every template kept for good, as folds are; and
listing, signing and vetting modules are still [open](architecture.md#open).

## Costs, leaks and refusals

| | A: actions, named | B: the form grows | C: one command |
|---|---|---|---|
| **New concepts** | a name for a list of actions | none; the form widens | a module kind, an adopt command, a fold |
| **Cost now** | two tables, an offer function, expansion at proposal, the founding naming it; human-only, install and upgrade defaults join the forms | widen `policy.default`; move its structural half into circle-policy; standing for structure | a command, its fold, its guard over every item, module signing |
| **Cost later** | none beyond offering versions | every form carries every coop shape | every template version kept for replay; vetting and listing |
| **Log** | one entry per action, each under its own power, grouped by the motion they cite | the same | one entry; what it did read only by folding |
| **Divergence** | `policy.standing`, as built | `policy.standing`, widened to structure | a new standing for the module, per item |
| **What leaks** | nothing: each action already passes its own guard | the register names core circle's things: a core feat using another | writes stay home, unless it calls each published write |
| **What refuses** | each action's own guard at proposal and carry-out; the founding's `first` guard naming the template | the same, plus `feat-check` on the register | one guard re-judging every item; a refusal names an item inside one write |
| **Shapes per form** | many | one | many |
| **Third parties** | later, as module listing allows | never | built in, with vetting still open |

Prior art, as inspiration only: a distribution's installer offering a
few named profiles that preselect packages, every choice still the
user's to change; a template repository that makes a new project as
ordinary commits, after which it shares nothing with its template.

## The default template

Each form gets one default template, `<form>:worker` for the two forms
built, read below for `scop-sarl-fr`. What it says of the five questions
the operator's word and the two folded decisions raise:

| Question | The default template says | Why |
|---|---|---|
| **Human-only commands** | Lanterne's five rules: votes; approvals and refusals; payments; hiring and candidacies; who is a member | they cover the AI Act's high-risk employment area and GDPR art. 22 decisions; a coop that wants fewer ends one by motion |
| **Who may run an install** (`cella-install-run-authority`) | the root circle, by motion only: `install-feats` held collectively by the root circle, as Lanterne's founding has it; no technical admin mandate | under the install memo's model A an install is a motion and nothing else, with no build to operate; installing changes what every member's tools do, which is the root circle's |
| **Whether a feat's upgrades apply by themselves** (`cella-install-upgrade-policy`) | security fixes and patch releases apply by themselves; a minor release applies by itself 7 days after it is offered, unless a motion holds it; a major release waits for a motion | a coop on a phone and no admin must stay patched; behaviour that changes what members see gets a week's notice; nothing reshapes the coop without a vote |
| **Support mandates** | none: each is granted by motion, for one person, at most 30 days | a template cannot name an outside person, and a standing grant is the backdoor support mandates exist to avoid |
| **Quorums and procedures** | the form's: `ordinary`, `extraordinary` and cella's four | the law's floors live in the form; a template never loosens them |
| **Circles** | the root circle and one coordination circle; the bundle gives each its `read`, `propose`, `discuss` | the fewest circles that let work start; a coop adds the rest by motion |
| **Installs** | governance, office and operations: proposal, meeting, document, report, project, task, timesheet | no category that keeps jurisdiction data, so it installs in every country; finance and people once the coop's books are ready |
| **Open books** | adopted: `read` on the root circle's member role, and the disclosure rule's defaults | a worker coop's norm; one motion ends it |

A second template per form, `<form>:small`, for a coop of up to ten
people: one circle, consent everywhere the law allows, no coordination
circle. Whether to offer it now is in the decide item below.

## The docs diff, proposed

Not applied; each hunk lands with the change that builds it.

```diff
--- architecture.md, Human-only commands
-- **Started from a template**: a new coop's rules come from the template
-  it adopts in one motion, so it need not vote for days to keep agents
-  out of what it would; until templates are built, Lanterne's founding
-  motion adopts five, naming its votes, approvals, payments, employment
-  and membership.
+- **Started from a template**: a new coop's rules come from the template
+  it adopts in one motion ([templates](#templates)); every form's
+  default template carries five, each a default of the form, naming its
+  votes, approvals, payments, employment and membership, which a coop
+  leaves by motion as it leaves any default.
```

```diff
--- architecture.md, Policies (after "A legal form supplies default policies")
+**A template is a motion's actions, named.** Cella offers beside each
+form one or more templates, `<form>:<name>`, each a version, its form,
+and an ordered list of motion actions of the kinds `motion.carries`
+registers, hashed; the motion feat keeps them (`motion.template`). A
+motion proposed from a template is its expansion against the coop's
+state: an action already in force dropped, a policy it replaces named
+in `replaces`; members amend it as any motion, and it records the
+template, its version and the hash it was offered. Every policy a
+template carries takes a default of its form, so `policy.standing`
+says where a coop left it; its installs, circles and roles are the
+coop's state once carried out. A new version changes no coop. A
+template names no person, grants no support and no power to a class:
+each grant it carries is a mandate on a circle or a role. Every action
+it carries cites its motion, so a reader sees an adoption as the motion
+and the entries citing it, one grouped change.
```

```diff
--- architecture.md, Who may run it
-| A technical admin | Holding a scoped mandate granted once by motion: install and upgrade, say, but not retire. |
-| An upgrade policy | Adopted once by motion: security fixes at once, minor releases weekly, major ones by motion. |
+| An upgrade policy | A rule adopted by motion, a default of every form: security fixes and patches at once, a minor release {notice: 7} days after it is offered unless a motion holds it, a major one by motion. |
```

```diff
--- trust.md, The first entry founds the coop
-  It names the legal
-  form the coop chose, one cella offers, and brings in its founders,
+  It names the legal
+  form the coop chose, one cella offers, and the template of that form
+  its founding motion started from, if any, and brings in its founders,
```

```diff
--- forms.md, SCOP SARL, France (and Cooperativa de trabajo asociado, Spain)
+| `human-only-votes` … `human-only-membership` | rule | five rules: only a person votes, approves, pays, hires, decides who is a member | cella |
+| `upgrades` | rule | security fixes and patches apply at once; a minor release {notice: 7 \| more is stricter} days after it is offered; a major one by motion | cella |
```

```diff
--- circle/index.md, The default bundle
-from its wording, so the bundle is a template each coop changes by
+from its wording, so the bundle is one each coop changes by
```

The last hunk frees the word: "template" names the coop's, and the
bundle's own mandates are its **bundle mandates** (`circle.templated`
renamed `circle.bundled` with them). Two other uses stay, being other
things: the demo's Postgres template database, and a generated
document's template text.

## The decide item

Replaces `cella-install-run-authority` and
`cella-install-upgrade-policy`; settles the template half of
`cella-human-only-commands`. The laptop session places it on the dash.

**Question**: How does a new coop start from a template, and what does
the default template say about agents, installs and upgrades?

```json
[
  {
    "label": "A template is a motion's actions, named (my pick)",
    "tradeoffs": "No new command, guard or entry kind: each action is written and judged as today, divergence is policy.standing as built. Human-only, install and upgrade rules become defaults of every form. Default template: Lanterne's five human-only rules; installs by the root circle's motion only, no technical admin; security and patch upgrades at once, minor after 7 days unless held, major by motion; no support mandate. Third-party templates wait on module listing.",
    "prompt": "Pick A: the motion feat keeps templates (motion.template, motion.template_action, motion.offer_template), each <form>:<name>, versioned and hashed, a list of motion actions; proposing from one expands it against the coop's state; the founding names the template it started from. Add the human-only, install-feats and upgrades defaults to scop-sarl-fr and cta-es, offer <form>:worker for both, rename the default bundle's 'template' to bundle mandates. Apply the design's docs diff with the changes that build it."
  },
  {
    "label": "The legal form grows into the template",
    "tradeoffs": "One concept instead of two, one standing table for everything. But the policy register would name core circle's installs and circles, which needs the circle-policy graft to own that half; law and practice fuse, so each form offers exactly one coop shape. Same default answers as A.",
    "prompt": "Pick B: widen policy.default to installs, circles, roles and layout, owned through circle-policy; a coop's founding takes its form whole; standing covers structure. Same default answers as A."
  },
  {
    "label": "A template is a module, adopted by one command",
    "tradeoffs": "Publishable by federations, one line in the log. But one command writing many slices' rows breaks writes stay home unless it calls each published write; every template version is kept for replay forever; listing, signing and vetting modules are still open. Same default answers as A.",
    "prompt": "Pick C: templates are reverse-DNS modules, signed by their publisher, adopted by circle:template:adopt, one entry folded into each slice's published writes. Plan module listing and vetting first."
  }
]
```

Two smaller rulings ride on it, each with a default the pick builds:
whether to offer `<form>:small` beside `<form>:worker` now (default: not
until a pilot coop asks), and whether the upgrade notice is 7 days
(default: yes).

## Sources

- Cella: [architecture](architecture.md) (policies, human-only
  commands, agents, IV. Composition, who may run it, locales, open),
  [legal forms](forms.md),
  [circle](../../apps/org/core/feats/circle/index.md) (installing, the
  default bundle, collective mandates), [trust](trust.md) (the first
  entry), [operations](operations.md) (upgrades, the demo's template),
  [glossary](glossary.md) (upgrade policy).
- The fixtures: Lanterne's founding motion `m-2021-001` and its
  `circle.toml`, Telar's `cta-es` founding, and `motion.carries` as
  registered in the pg drivers.
- The install memo, [26-12-07-install-model](26-12-07-install-model.md),
  whose model A this design assumes; under its B or C an install's
  authority question returns as who may start a build.
- The eight example coops (ES, FR, UK, IT, US, CA, NL, FI) are a held
  stream, not on main: only France's and Spain's forms are built, so
  the default template is read for those two, and each new country
  brings its form and its `<form>:worker` together.
