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
> values every generated template carries, and answers their word of 23
> Dec on the template's contents: "you pick your primary legal form, your
> primary organization template, and maybe one or two other major params
> and the system builds you a template. In other words, parametric design
> templates." It weighs three shapes against
> [policies](architecture/policies.md), [legal forms](forms.md),
> [installing](../../apps/org/core/feats/circle/index.md#installing),
> [human-only commands](architecture/agents.md#human-only-commands),
> [who may run it](architecture/shells.md#who-may-run-it),
> [the first entry](trust.md#one-server) and the install memo
> ([26-12-07-install-model](26-12-07-install-model.md)), and proposes a
> docs diff it does not apply. Its reviewable page is
> [26-12-07-templates.html](26-12-07-templates.html), beside it; its
> first version is on claude.ai at
> <https://claude.ai/artifact/W2hPZHgNcEqYi1Jsqdkx1X>.

**In short.** Most of a template exists already. A motion carries an
ordered list of actions (`motion.carries`, 26 kinds), a policy action
may take a legal form's default (`takes`), and the register says of
each default whether a coop took it, left it, or holds it at an old
wording (`policy.standing`). Lanterne's founding motion is a template
written by hand: 95 actions, 40 of them taking `scop-sarl-fr`'s
defaults. What is missing is a **name for the list**, so cella can
offer it, a coop can adopt it in one motion, and anyone can see later
where the coop departed from it. The design is **shape A, a template is
a motion's actions, named**, which the operator approved on 23 Dec: a
list of actions that prefills one ordinary motion; every action is
written, guarded and folded as today, and a template adds no command,
no guard and no entry kind of its own. No template is fixed per form:
**a generator builds each coop's** from four parameters, its legal form,
its kind, its size and whether it keeps its books from its founding
([the generator](#the-generator)), and the coop tries it by founding one
in a demo room of its own ([where it is tried](#where-it-is-tried)).

```mermaid
flowchart BT
  J["jurisdiction<br/>cella.jurisdiction"] --> F["legal form<br/>policy.form: the law's defaults"]
  F --> G["generator<br/>form, kind, size, books"]
  G --> T["template<br/>a named list of motion actions"]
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
| install authority | `policy` (mandate) | `install-feats`, the form's default, held by the root circle |
| upgrade policy | `policy` (rule) | not yet: no slice reads one on main |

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

**What the generator emits on main.** Until the mandates stream builds
those grants, a person's powers over their own are the form's rights,
which every founding on main takes (Lanterne's and Telar's, seventeen
each): the generator's version 1 takes them as they do, and its next
version, once the grants above are built, emits the table above in their
place. It never emits a grant a design still awaiting its build proposes.

**The root circle** is cella's privileged, built-in circle, every
coop's one, made by its founding; what a coop calls it, an assembly or
a general meeting, is its display name, set at its founding. A
template's grants and rules at the top name the root circle, never a
display name.

**Generated, versioned and hashed.** A template is what the generator
builds from its parameters, never a list kept by hand: its name is
`generated`, its version the generator's, its parameters the four it
was given, and its hash the BLAKE3 of its list as canonical JSON, so
`scop-sarl-fr/worker/small/later@1` says all of it. The same parameters
at the same version give the same list and the same hash on every run.
A template names exactly one form, so one country; every policy it
holds takes a default of that form. A release that changes the
generator gives it a new version and changes no coop.

**The axes, kept apart.** Jurisdiction picks the forms; a form admits
the kinds its law allows; size and books are the coop's to say; language
is a person's and the org's, never the template's. A template's legal
wordings are its form's; its friendly wordings and titles are messages,
translated as every slice's are once the language stream lands. Formats
follow the person. So a French SCOP reading cella in English is
`scop-sarl-fr/worker/…` and the `en` messages, never an "English SCOP
template".

## Adopting at the founding

```mermaid
sequenceDiagram
  participant F as founders
  participant S as scope:found (check first)
  participant L as log
  F->>F: pick a form, a kind, a size, books
  F->>F: the generator builds the template
  F->>F: strike or change actions, all decide by consent
  F->>S: founding names the generator, its version,<br/>its parameters and the hash
  S->>S: guard: form offered, policies take its defaults,<br/>the parameters' form is the founding's, each action sound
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
| What the founding entry names | the form | the form, and the generator's version, the parameters and the hash of the list it was offered |
| What its guard adds | none | the parameters' form is the founding's own; nothing else, since each action is already judged as the founding writes its rows, and the founders' edits are the actions themselves |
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

A coop founded without a template, or on an older version, proposes
from one later: it gives the generator its kind, size and books, its
form being its founding's, and the list it builds is proposed as one
motion. Proposing from a template **expands** it against the coop's state: an
action already in force is dropped (a policy taking the same default at
the same wording, a feat installed, a circle of that id), a policy that
would replace one of the coop's names it in `replaces`, and the rest is
kept in order. The expansion is the motion: members amend it as any
motion, and the motion records the generator's version, the parameters
and the hash of what it was offered. Its procedure is what its actions' mandate
chains ask, as always: a template replacing a protected policy is
decided by the extraordinary assembly.

**An adoption reads as one grouped change.** Every action a motion
carries cites it: each is listed in `motion.cites` by
`motion.register_cite`, its payload naming the motion, and settles only
once that motion has passed ([the motion
feat](../../apps/org/feats/motion/index.md)). The motion's own entry
names the generator's version, the parameters and the hash of what it
was offered. So the log already holds the grouping: the motion's entry and every
entry citing it, in order, are the adoption, and the coop's pages show
them as one grouped change, the motion's page listing beneath it each
action as carried out. That grouped view is how a reader sees an
adoption, at the founding or later; it needs no new entry kind and no
mechanism beyond the cite the code has.

```mermaid
flowchart TB
  M["entry: the motion, closed and passed<br/>names version, parameters, hash"]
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
the form's, and the practice it adds (the human-only rules, open books,
and the upgrade rule once a slice reads it) becomes defaults of the
form too, marked "cella" as `propose` and `read` are. So every policy a template carries
has a standing, and the circle's page, the motion's page and the
statutes' departures list say where a coop left it, with no new
machinery.

Structural items, installs, circles, roles and the layout, have no
standing: once carried out they are the coop's state, and a later
change is a motion like any other. A coop's page can still show "from
`scop-sarl-fr/worker/small/later@1`" beside each, read from the action's
entry.

A new version of the generator changes nothing in a coop. For the same
parameters its new policy wordings show as **updated**, exactly as a
form's update does today; its new structural items show as offered, and
a motion proposed from the new version, or from other parameters, as a
coop that grew asking for `medium`, expands to only what the coop lacks.

## The three shapes

### A. A template is a motion's actions, named (approved)

Built by the motion feat, which is `builtin` and already owns
`motion.carries`: the generator, in its shared models, builds the list
from the parameters and the form's defaults, and no table keeps a
template ([where it runs](#where-it-runs)). Its actions name kinds,
feats and powers by their string, as a fixture's `[[motion.action]]`
does: data, never an import, so sealing holds. Proposing from a
template is a motion naming what it was offered. Its policy items take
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
listing, signing and vetting modules are still [open](architecture/open.md).

## Costs, leaks and refusals

| | A: actions, named | B: the form grows | C: one command |
|---|---|---|---|
| **New concepts** | a name for a list of actions | none; the form widens | a module kind, an adopt command, a fold |
| **Cost now** | the generator, expansion at proposal, the founding naming it; the human-only and open-books defaults join the forms | widen `policy.default`; move its structural half into circle-policy; standing for structure | a command, its fold, its guard over every item, module signing |
| **Cost later** | a generator version per change of its tables | every form carries every coop shape | every template version kept for replay; vetting and listing |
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

## The generator

No template is fixed per form: the generator builds each coop's from
four parameters, and cella chooses what each one changes. The
operator, 23 Dec: "Build something and I will try it."

```mermaid
flowchart LR
  F["form<br/>scop-sarl-fr, cta-es"] --> G["generator v1"]
  K["kind<br/>worker"] --> G
  S["size<br/>small, medium"] --> G
  B["books<br/>later, now"] --> G
  G --> T["the list of actions<br/>scop-sarl-fr/worker/small/later@1<br/>its BLAKE3"]
  G -. "refused, naming the parameter<br/>and what the form offers" .-> R["no template"]
```

| Parameter | Values on main | What it picks |
|---|---|---|
| `form` | `scop-sarl-fr`, `cta-es` | the jurisdiction, the law's procedures, mandates, rights and rules, and the kinds it admits |
| `kind` | `worker` | what the members are to the coop; `association`, `club` and `collective` come with a form whose law admits them, and no form on main does |
| `size` | `small`, `medium` | one circle, or the root circle with a coordination circle beside it |
| `books` | `later`, `now` | whether the coop keeps its books in cella from its founding, the one more parameter that decides much: half the installs and every jurisdiction check turn on it |

### What every template holds

| Part | Value | Why |
|---|---|---|
| procedures | every procedure default of the form: `consent`, `majority`, `two-thirds`, `election`, `ordinary`, `extraordinary` | the law's floors live in the form; a template never loosens them |
| the root circle's powers | every mandate default of the form, held by the root circle as the form words it: admitting, suspending and excluding members, adopting and ending policies, seats, circles, layout, documents, the distribution | what the law gives the general meeting, and cella's practice beside it |
| who may run an install | the root circle, by motion only: the form's `install-feats`, held collectively by the root circle; no technical admin mandate | under the install memo's model A an install is a motion and nothing else, with no build to operate; installing changes every member's tools, which is the root circle's |
| a seat's powers | the form's `propose`, `discuss` and `read` of its own circle, on the participant role | so the founders work from the first day |
| human-only commands | Lanterne's five rules: votes; approvals and refusals; payments; hiring and candidacies; who is a member, each a default of the form | the AI Act's high-risk employment area and GDPR art. 22 decisions; a command no feat installed yet is no flaw (`circle_policy.human_only_flaw`), so the five read alike whatever is installed |
| the law's rules | `work-share` and `reserves` for `scop-sarl-fr`; `reserves` and `education-fund` for `cta-es` | the law's |
| rights | every right of the form, as both foundings on main take them | a right whose feat is not installed holds once it is; the mandates stream's grants replace them in a later version |
| support mandates | none | each names an outside person, by motion, for at most 30 days |
| upgrades | not in version 1: no slice reads an upgrade policy on main | its values wait for the slice that reads it: security fixes and patch releases at once, a minor release 7 days after it is offered unless a motion holds it, a major one by motion |
| installs | meeting, document, report, project, task, beside the builtins | governance, office and operations: no feat keeping jurisdiction data, so they install in every country |

### What each parameter changes

| Parameter = value | Adds | Leaves out |
|---|---|---|
| `form = scop-sarl-fr` | its defaults; jurisdiction `fr` | |
| `form = cta-es` | its defaults; jurisdiction `es` | |
| `kind = worker` | open books: `read` of every circle's records on the root circle's member role, and the disclosure rule at the disclosure study's defaults, as Lanterne's; `timesheet` installed | |
| `size = small` | nothing more: the root circle decides by `consent` where its mandates' chains leave it free; the law's acts keep `ordinary` and `extraordinary` | a coordination circle |
| `size = medium` | a `coordination` circle (`circle`), made first, deciding by `consent`, with the default bundle and `arrange-features` over itself, the one policy it carries taking no default, since it names a circle only a medium coop has; the root circle decides by `majority` (`amend-circle`), since a circle decides by `consent` or `majority` alone (`circle.circle.procedure`), and the law's acts keep `ordinary` and `extraordinary` | |
| `books = later` | nothing more | the finance, business and people categories |
| `books = now` | account, transaction, bill, returns, invoice and contact installed; with `kind = worker`, employment, payslip and expense too | |

Its tables give 2 × 1 × 2 × 2 = **8 templates on main**. Seats are never
the template's: the founding page asks who sits in each circle, and a
coordination circle starts with the seats the founders give it there.

### What it refuses

| Asked | Refused with |
|---|---|
| a form cella does not offer | the forms offered: "`it-coop` is no form cella offers: it offers `cta-es`, `scop-sarl-fr`" |
| a kind the form does not admit | the kinds it admits: "`association` is no kind `scop-sarl-fr` admits: it admits `worker`" |
| a size or books value it lacks | the values it takes |
| `books = now` where a feat it installs lacks the form's country | the feat and the country, as `circle.install_flaw` says it |

Version 1 emits only the action kinds `motion.carries` registers on main
and the grantees main reads: the root circle and the circle it makes,
the participant and member roles. It never emits a grant a design still
awaiting its build proposes, the mandates stream's holder-scoped
mandates or the upgrade rule. Every policy it emits takes a default of
the form at its wording, the human-only rules, the open-books mandate
and the disclosure rule joining both forms as cella's defaults for it,
but coordination's arranging of its own features, which names a circle
only a medium coop has: as a default it would read as left in every
other coop.
A slice test holds every combination's actions to `motion.carries`, the
catalogue's feats and the form's defaults, and its hash stable.

### Where it runs

| What | Where | Why |
|---|---|---|
| the generator | the motion feat's shared models, `apps/org/feats/motion/shared/models/templates/`: a pure function of the parameters and the form's defaults, its tables of parameter to actions beside it as data | the lowest node holding what it reads: the form's defaults are core policy's, which any feat reads, and the list of actions is the motion feat's (`motion.carries`); motion is `builtin`, so every coop has it. Its tables name kinds, feats and powers by string, as a fixture's actions do, never as imports |
| its readers | the founding page in the web shell; proposing from a template in the motion feat | a shell composes; the founding's graft, membership-motion, joins motion and reads its models |
| the founding's record | `membership-motion:scope:found` names `template: {version, parameters, hash}`; its guard adds only that the parameters' form is the founding's | every action is judged as the founding writes its rows; the hash is of the list offered, the founders' edits being the actions themselves |

### Where it is tried

```mermaid
flowchart LR
  V["the operator, or any visitor"] --> P["demo.cella.coop/found"]
  P --> C["a room: a copy of<br/>the unfounded template"]
  C --> F["the founding page<br/>form, kind, size, books"]
  F --> L["the founded coop's Inbox"]
```

| Place | A fresh unfounded database? | A host change? |
|---|---|---|
| the stream's dev server | none for cella: the box's per-branch servers serve corpus's branches | a new service on the box |
| the preview, cella.dev.corpus.pub | no: one database, main on a fresh Lanterne, seeded at each start | a second database and route |
| **the demo's rooms**, demo.cella.coop | **yes**: each room is a copy of a template database, so a second template, migrated and never founded, gives every visitor a fresh unfounded scope | **none**: `cella demo template --unfounded`, the front's second door and the module's setup building both templates are cella's code; the host's `demo.nix` keeps its options |

So the founding flow is tried in the demo's rooms. A visitor opening
`/found` gets a room copied from the unfounded template, which the
module's setup builds beside Lanterne's; the room's server shows the
founding page because its log is empty, and the founders it names sign
in by demo keys, TEST-ONLY, as the demo's members do. It reaches the
operator with the demo's next deploy. Locally and in the e2e scenarios,
`cella db reset` with no seed gives the same empty log.

### The three questions, answered

The decide item is dropped: its three questions are answered by the
values every template carries, which the operator leaves to cella.

| Question | Every template says |
|---|---|
| Which commands are human-only (`cella-human-only-commands`) | the five rules, defaults of every form; a coop ends one by motion |
| Who may run an install (`cella-install-run-authority`) | the root circle, by motion only; no technical admin |
| Whether a feat's upgrades apply by themselves (`cella-install-upgrade-policy`) | security fixes and patches at once, a minor release after 7 days unless a motion holds it, a major one by motion; emitted once a slice reads it |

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
+  it adopts in one motion ([templates](#templates)); every template the
+  generator builds carries five, each a default of the form, naming its
+  votes, approvals, payments, employment and membership, which a coop
+  leaves by motion as it leaves any default.
```

```diff
--- architecture.md, Policies (after "A legal form supplies default policies")
+**A template is a motion's actions, generated.** The motion feat's
+generator builds a coop's template from its form, its kind, its size
+and whether it keeps its books from its founding: an ordered list of
+motion actions of the kinds `motion.carries` registers, named by the
+generator's version and those parameters and hashed, and refused,
+naming the parameter and what the form offers, where the code lacks the
+combination. The founding names the template it started from; a
+motion proposed from one later is its expansion against the coop's
+state: an action already in force dropped, a policy it replaces named
+in `replaces`; members amend it as any motion, and it records the
+version, the parameters and the hash it was offered. Every policy a
+template carries takes a default of its form, so `policy.standing`
+says where a coop left it; its installs, circles and roles are the
+coop's state once carried out. A new version changes no coop. A
+template names no person and grants no support; its grants are
+mandates on a circle or a role, and the form's rights until the
+mandates stream makes them grants. Every action it carries cites its
+motion, so a reader sees an adoption as the motion and the entries
+citing it, one grouped change.
```

The next lands with the slice that reads an upgrade policy, not before:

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
+  form the coop chose, one cella offers, and the template its founding
+  motion started from, if any, by the generator's version, its
+  parameters and its hash, and brings in its founders,
```

```diff
--- forms.md, SCOP SARL, France (and Cooperativa de trabajo asociado, Spain)
+| `human-only-votes` … `human-only-membership` | rule | five rules: only a person votes, approves, pays, hires, decides who is a member | cella |
+| `open-books` | mandate | the root circle's member role reads every circle's records | cella |
+| `disclosure` | rule | open books shares a total of members' own figures only past the disclosure study's thresholds | cella |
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
  stream, not on main: only France's and Spain's forms are built, both
  worker coops, so the generator offers those two and the kind `worker`,
  and each new country brings its form and the kinds its law admits
  together.
