+++
title = "How an org complies with its jurisdiction, its legal form and the standards it adopts: a design, 27 December"
updated = 2026-12-27
+++

# How an org complies with its jurisdiction, its legal form and the standards it adopts

> A design for the operator's review before any build, answering their
> word of 27 Dec, on whether approving a surplus is refused when its
> interest is above art. 14's ceiling: "We should think about a
> compliance system compatible with the mandate system. Think of it
> like something related to the jurisdiction system, perhaps
> generalizing it. We can comply to a jurisdiction, or to a legal form
> in a jurisdiction or even to an ISO standard or another 3rd party
> standard." It weighs what main holds, [the jurisdiction
> record](architecture/locales.md#the-jurisdiction-record), [jurisdictions in
> the feats](architecture/locales.md#jurisdictions-in-the-feats), [legal
> forms](forms.md), [policies](architecture/policies.md) and [rules,
> enforced twice](architecture/record-changes.md#rules-enforced-twice), against the
> mandates design the operator approved on 26 Dec ([every power from a
> mandate](architecture/commands.md#every-power-from-a-mandate), its version
> 12), the template generator
> ([26-12-07-templates](26-12-07-templates.md#the-generator)) and
> [standards at the edges](architecture/locales.md#standards), and proposes a
> docs diff it does not apply. Its reviewable page is
> [26-12-27-compliance.html](26-12-27-compliance.html), beside it.
> Every sentence here that states a law is the building lane's reading,
> unreviewed, as [legal forms](forms.md) says of its own.

**In short.** An org complies with a set of **rulebooks**, a word this
design coins: each a jurisdiction (France, California), a legal form
within one (a SCOP SARL) or a standard a third party publishes (the
ESUS approval, ISO 9001), nested where one refines another, so a SCOP
SARL refines French coop law, which refines France, which refines the
EU. A rulebook contributes dated rules of three kinds, each one a part
cella already has: **mandates**, the legal mandates of the approved
design, which only a law grants and a standard only requires;
**constraints**, a slice's rule `by` a rulebook, its guard judging it
only where the org complies with that rulebook on the verdict date;
and **values**, the plain data the feats keep per jurisdiction today,
keyed by rulebook. What the org complies with by registration, its
jurisdiction and its legal form, it holds from its build and its
founding; a standard it adopts and drops by motion, as a policy of its
root circle, an entry in the log. Where two rulebooks disagree, a rule
is set aside only by a law refining it, and a standard sets nothing
aside, even one refining a law: its values are held to the law's, the
stricter binding, and one setting an unordered value otherwise is
refused at adoption. A refusal
names its rule, its rulebook and the day it judged by, with the fix.
Mandates say who may act; rulebooks say what anyone may do at all.

```mermaid
flowchart BT
  EU["EU<br/>jurisdiction"] --> FR["FR<br/>jurisdiction"]
  FR --> COOP["coop-fr<br/>legal form: loi n° 47-1775"]
  FR --> SARL["sarl-fr<br/>legal form: Code de commerce"]
  COOP --> SCOP["scop-sarl-fr<br/>legal form: loi n° 78-763"]
  SARL --> SCOP
  FR --> ESUS["esus-fr<br/>standard: the ESUS approval"]
  ISO["iso-9001:2015<br/>standard"]
  SCOP -. "by registration:<br/>the build and the founding" .-> ORG(("Lanterne"))
  ESUS -. "by motion:<br/>a policy of its root circle" .-> ORG
  ISO -. "by motion" .-> ORG
```

## What an org complies with

A **rulebook** is one source of rules an org complies with: its id, its
kind, the rulebooks it refines, its title, and its source, a law by its
reference or a standard by its publisher and edition. The word is
coined. *Proposed*: the name, weighed against *regime*, which reads as
a tax word in English and a French legal term, *code*, which collides
with source code and with the Code de commerce, and *standard*, which
names one kind of three and collides with [standards at the
edges](architecture/locales.md#standards); the system that keeps them is
**compliance**.

| Kind | Examples | Its id | How an org comes to comply |
|---|---|---|---|
| jurisdiction | the EU, France, the United States, California | its ISO 3166 code as the jurisdiction record writes it, `FR`, `US-CA`; `EU` for the Union | by registration: the build's `[jurisdiction]`, as today |
| legal form | French coop law, a SARL, a SCOP SARL, a cooperativa de trabajo asociado, a worker cooperative corporation | the form's id as [legal forms](forms.md) names it, `scop-sarl-fr`, `cta-es`, `worker-coop-ca`; a statute shared by forms its own, `coop-fr` | by registration: the founding names the form |
| standard | the ESUS approval, a certification, ISO 9001, an accounting standard | its publisher's designation and edition, `esus-fr`, `iso-9001:2015` | by the org's decision: adopted and dropped by motion |

**Nested where one refines another.** A rulebook refines the rulebooks
whose rules hold wherever it holds, and complying with it is complying
with every rulebook it refines, transitively: an org registered as a
SCOP SARL complies with `scop-sarl-fr`, `coop-fr`, `sarl-fr`, `FR` and
`EU`. A jurisdiction refines the jurisdiction above it, as the record's
hierarchy reads today, a country, then a state or province, then a
locality, and a country of the Union refines `EU`. A legal form refines
its jurisdiction, or the forms it is made of: a SCOP SARL is a SARL
under the coop statute, so it refines both, and its own law, loi
n° 78-763, adds what a SCOP alone is held to. A standard refines the
jurisdiction it is published under, as the ESUS approval refines
France, or none, as ISO 9001 refines none. Refinement may join two
parents, so the rulebooks form a graph with no cycle, never a tree, and
`cella check registry` refuses a cycle.

**The catalogue** is core's: the rulebooks cella offers, each with its
kind, its parents, its title and its source, in the notary's schema
beside the jurisdiction record (`cella.rulebook`, a name this design
coins), since every feat's SQL reads `cella.*`. It is a build input as
the jurisdiction record is: `cella registry` makes it from the
rulebooks the installed slices hold data or rules for, and `cella
migrate` writes it. *Proposed*: the GDPR's legal mandates, which both
packs hold apart today, move to `EU` once, which `FR` and `ES` refine.

## What a rulebook contributes

Each rule a rulebook contributes is dated: in force from a day, until
the day the first row superseding it takes effect or the day its law
fixed, read on the verdict date and never by `now()`, so a past day's
rule reads as it stood. A rulebook's rows are appended, never edited,
as the approved design holds the legal rows: the law changing is cella
changing, a release appending a row that names the row it supersedes
and the day it does. A rule is of one of three kinds, and each is a
part cella already has, read by its rulebook.

| Kind | What it is | Where it lives today | What the rulebook adds |
|---|---|---|---|
| mandate | a power the rulebook grants, or one it requires the org to grant | the legal mandates of the approved design, `policy.legal`, keyed by form | keyed by rulebook; a standard's are required, never granted |
| constraint | what a guard refuses whoever acts | a slice's rule (`rules.ts`) and its guard, binding every org | its rule names the rulebook it states, `by`, and binds only an org that complies with it |
| value | a rate, a chart's codes, a report the rulebook requires | the feats' jurisdiction data, `models/jurisdictions/<code>.ts`, in `cella.jurisdiction_data` | keyed by rulebook, a jurisdiction being one kind |

### Mandates: only a law grants

**A law grants; a standard requires.** Where a law prescribes a power,
the GDPR's keeping and erasing of one's own data, the Code de
commerce's member's withdrawal, its rulebook holds it as a legal
mandate, as the approved design says, its issuer the law and no circle,
read live from the rulebook's dated rows: `policy.legal` is keyed by
rulebook where the design keys it by form, so the GDPR's sit in `EU`
and the withdrawal in `coop-fr`, held by every org complying with them.
A standard grants nothing: an org complies with it by its own decision,
so what it asks the org to grant is a mandate the org grants, issued by
its root circle's motion like any other. A rulebook may **require** a
mandate: that someone hold a power over a scope while the org complies,
as a SARL must have a gérant (Code de commerce art. L223-18) and an ISO
9001 certification asks that its auditor read the records an audit
covers, for the audit's days. A required mandate is a constraint on the
org's policies, judged where they change: a motion that ends the last
mandate granting a power a rulebook the org complies with requires is
refused, naming the rulebook and the power, and so is adopting a
standard whose required mandates the org holds none of, as its motion
is proposed, its fix the mandates that motion may carry with it.

### Constraints: a rule by a rulebook

**A constraint is a slice's rule that names its rulebook.** It is
written once, as data, by the slice that owns what it guards, with the
builder every rule uses, and compiled to its guard
([rules, enforced twice](architecture/record-changes.md#rules-enforced-twice)); the
one thing it adds is `by`, the rulebook and the rule it states:

```ts
// account-returns/shared/models/rules.ts
export const within = rule({
  on: approve,
  by: { rulebook: 'coop-fr', rule: 'art-14' },
  // Art. 14: the TMO's average over the three civil years before the assembly, plus 2 points.
  when: (s) => s.ceiling.isNull().or(s.rate.lte(s.ceiling)),
  refuse: {
    reason: '{rate} % is above the {assembly} ceiling of {ceiling} %',
    fix: 'Adopt terms paying at most the ceiling before approving the surplus.',
  },
})
```

Its guard refuses only where the org complies with the rulebook on the
verdict date (`circle.complies('coop-fr', cella.verdict_date())`, a
name this design coins), so the same graft installed in Telar's Spain
refuses nothing by art. 14. A constraint's values are the state its
guard reads, never the rulebook's data in the rule's body: the ceiling
is account's to compute from the TMO, which is France's value, and the
rule compares the rate with it. `decide` reads the same compliance, so
the preview refuses what the notary does, and the conformance test
generates an org complying and not.

**Where a constraint lives** is where every guard does: the lowest
slice owning what it guards, or the graft joining the slices it spans
([guards](architecture/guards.md)). A rulebook is never a folder of
code: like a pack today, it is a registry view of what each installed
slice holds by it, `cella registry --view coop-fr`, its constraints
and values listed beside the rules it lists that no slice states yet,
each a gap in sight.

### Values: the jurisdiction data, keyed by rulebook

**A value is plain data a slice keeps per rulebook**, as a feat keeps
per jurisdiction today: its models declare the shape, and each rulebook
it holds values for fills it, read by the build, never run, into core's
data table, which its SQL reads through `cella.jurisdiction_data`
generalised to `cella.rulebook_data(slice)`, the merge of every
rulebook the org complies with on the day, as [where two
disagree](#where-two-disagree) merges them. A country's file keeps its
levels as today, `FR`, `US-CA`, `US-CA/San Francisco`, each a
jurisdiction rulebook of its own; a legal form's or a standard's values
sit in `models/rulebooks/<id>.ts`, `transaction`'s chart in `FR`, the
coop statute's reserves in `coop-fr`, the ESUS approval's pay ratio in
`esus-fr`. A required report is a value: the rulebook names the report
and when it is due, and the slice that makes it shows what is due and
what is late; a report missed refuses no one, since an omission has
no write to refuse. What format the report takes is a codec's, at the
edges: a rulebook says *that* invoices go as EN 16931 over Peppol from
a day, the invoice's codec says *how* ([how it meets the
rest](#how-it-meets-the-rest)).

Because an org adopts a standard by motion, at run time, the build
carries the values of every rulebook its installed slices hold data for
under its jurisdiction and of every standard refining none, as small as
a jurisdiction's file; only what the org complies with on the day is
read.

## By registration, and by motion

| | Jurisdiction | Legal form | Standard |
|---|---|---|---|
| Comes from | the build's `[jurisdiction]` | the founding: its template's `form` | a motion of the root circle |
| In the log | no: a build input, as the record is today | the founding's entry | the policy's adoption, its entry |
| Ends by | a rebuild, which `cella migrate` refuses on a database made under another | a conversion to another form, outside this design | a motion ending the policy, or its `until` |
| Dropped by the org's decision | no | no | yes |

**What follows from registration** the org neither adopts nor drops: its
jurisdiction is the record its build names, and its legal form the one
its founding takes the defaults of, which the founding's entry already
names. A conversion from one form to another is a legal act cella does
not yet model, and this design names only its seam: a later entry
naming the new form from a day.

**A standard is adopted by a policy of the root circle.** *Proposed*,
(a) of two: complying with a standard is one binding sentence the org
adopts by motion, which is what a policy is, so it is a policy of the
root circle, of a kind of its own, `compliance`, beside mandate, rule and
procedure, marking the rulebook as its value:

```text
The coop complies with {rulebook: esus-fr} from {from: 2027-03-01} until {until: 2032-02-29}
```

Core copies it into its compliance table as it is adopted, on the same
verdict date, as it copies a mandate into `circle.mandate`
([values bind where they are read](architecture/policies.md)), and
`circle.complies` reads it with the registered rulebooks. So adopting a
standard gets everything a policy has, for nothing: the motion's
proposal checks it, its entry is the adoption's, a procedure may
protect it, the statutes list it in its order, its `until` ends it on
the day a certification lapses, and a motion ends it sooner. The other
way, (b), is a command of its own, `circle:circle:comply`, as installing
a feat is; it would give a standard a lifecycle no policy has, which
nothing here needs. A standard's required mandates and the policies
that tighten the org's rules to its values travel with it in the same
motion, prefilled as a template prefills a founding: adopting `esus-fr`
offers the pay ratio rule beside the compliance policy, and the org
edits what it carries.

**Adopting is judged before it binds.** The proposal of a motion
adopting a standard is refused where the org would at once be out of
it: a required mandate no one holds, or a rule policy of the org
looser than the standard's value. Each refusal names the rulebook, the
rule and the policy, and the fix is to carry the mandate or the
tighter policy in the same motion. What the org did before it complied
is never judged again.

## Where two disagree

Two rulebooks disagree only where both reach the same thing. A **law**
here is a jurisdiction or a legal form, a rulebook the org complies
with by registration; a standard is never one, whatever it refines.
*Proposed*, (a) of two: **a rule is set aside only by a law, and a
standard sets nothing aside.** The more specific rulebook wins only
where a law refines a law; in a chain whose refining rulebook is a
standard, every row is judged as two apart are, so the ESUS approval,
which refines France, is held to France's values as ISO 9001, which
refines nothing, is, and reads France's values where it sets none of
its own.

| Where | A law refining a law | Two apart, or a standard refining any rulebook |
|---|---|---|
| constraint | both bind, unless the refining law supersedes its parent's rule by name, the more specific law setting the general one aside | both bind: an act stands only where every constraint lets it, and a standard supersedes nothing |
| ordered value (an amount, a share, a day, a number) | the more specific law's, as levels merge today | the stricter, by the direction it declares (`more is stricter`, `less is stricter`), as a rule policy declares its own |
| list (reports required, powers required) | the union | the union |
| other value (a chart's codes, a format) | the more specific law's | two laws apart: refused by `cella check registry` unless a law refining both settles it; a standard's differing from a law's or another standard's: refused as it is adopted, naming both, the law's standing |
| mandate granted | both | both, where each is a law's: a standard grants nothing |
| an org's own policy | may tighten the settled value, never loosen it | the same, against the stricter |

So a standard an org adopts never loosens a law, even one it refines:
its ordered value binds only where it is stricter than the law's, its
other values never replace the law's, and it supersedes no rule. A rule
is set aside only by a law that refines the rulebook holding it and
names the rule, which a release writes as a row superseding it, a
jurisdiction's or a legal form's alone. `cella check registry` refuses
a supersession in a standard, one naming a rule of a rulebook its own
does not refine, and a law whose parents set one unordered value apart
and which settles neither. The other way, (b), lets the org order its
rulebooks by a policy, the first that sets a value winning; it lets an
org loosen a law by adopting a standard, which (a) never does.

An org's own rules sit under every rulebook it complies with. Art. 14
puts the ceiling, and the statutes choose the rate within it
(`account_interest`, copied into `account.terms`): terms adopted above
today's ceiling are refused as the motion is proposed, by the same
rule against the ceiling of the day, and an approval above the ceiling
of the year it approves is refused at the assembly that applies it,
since the ceiling moves with the TMO.

## The words of a refusal

A refusal is its rule's reason and fix, as today, with what the
rulebook adds between them: the rule's source, its rulebook's title and
the day it judged by, `<reason>, by <source> (<rulebook>, as in force
on <day>). <fix>`. The day is the verdict date, the day whose rows the
guard read; the rule's own rows, with the day each took effect and the
notice or the edition it cites, are on the rulebook's page the refusal
links to. As today, a reason names no person
([early and actionable](architecture/guards.md#early-and-actionable)).

| Rule | Refused | Said |
|---|---|---|
| art. 14 (`coop-fr`) | an approval at Lanterne's 2026 assembly paying 6 % | "6 % is above the ordinary assembly's ceiling of 5.3633333333333333 %, by loi n° 47-1775, art. 14 (French coop law, as in force on 2026-06-20). Adopt terms paying at most the ceiling before approving the surplus." |
| the pay ratio (`esus-fr`) | a payslip run paying above ten times the minimum wage | "the highest pay is above 10 times the minimum wage, by Code du travail art. L3332-17-1 (the ESUS approval, as in force on 2027-04-30). Lower it, or end the compliance policy by motion." |
| a required mandate (`sarl-fr`) | a motion ending the last gérant's mandate | "ending m-2021-001/12 leaves no one holding manage-company, which a SARL requires, by Code de commerce art. L223-18 (SARL, as in force on 2026-11-03). Carry a mandate granting it in the same motion." |
| an unordered value (`FR`, a standard) | adopting a standard that sets its own chart | "iso-x sets the chart otherwise than France does, by ANC regulation 2014-03 (France, as in force on 2027-01-12). A standard never sets a law's value aside: keep France's chart, and adopt no standard that sets another." |

The art. 14 example reads account's ceiling as main computes it,
5.3633333333333333 % for an assembly in 2026, from the TMO of 2023 to
2025 ([account](../../apps/org/feats/account/index.md)); the ESUS
reading, that the best-paid person earns at most ten times the minimum
wage and the five best-paid at most seven on average, is the lane's.

## The worked example: art. 14's ceiling

The held stream, *A capital's interest above art. 14's ceiling is
refused at the assembly that applies it*, plans the refusal as a rule
of the `account-returns` graft; on this design it is rebuilt so:

1. **The rulebooks.** `coop-fr`, French coop law, loi n° 47-1775,
   refines `FR`; `scop-sarl-fr` refines `coop-fr` and `sarl-fr`.
   Lanterne complies with all four by registration, its build naming
   France and its founding the SCOP SARL; Telar complies with `ES`,
   `EU` and `cta-es`, and Arbor with `US`, `US-CA` and
   `worker-coop-ca`.
2. **The value.** The TMO is France's, a published rate any law may
   draw on, so it stays in account's `FR` data, each half-year citing
   its notice; art. 14 is the coop statute's, so its rule is
   `coop-fr`'s, which refines `FR` and so reads its values.
3. **The constraint.** `within`, above, `by` `coop-fr#art-14`, refuses
   an approval whose terms pay above `account.ceiling(assembly)`; where
   no ceiling can be drawn it refuses nothing, and in an org that does
   not comply with `coop-fr` it is never judged.
4. **California.** Its law caps a year's distributions at 15 % of the
   contributions to capital (Corporations Code § 12451), another rule
   on another base, so it is `worker-coop-ca`'s own constraint, never
   art. 14 in another country; account's data at `US-CA` holds its
   rate as today.
5. **The org's own rule.** Lanterne's terms may cap the rate lower, at
   4 %, say: both bind, so an approval at 5 % is refused by the
   statutes' rule, with the policy's words, and one at 6 % by art. 14
   first, its rulebook named.
6. **The early refusal.** A motion adopting terms above the ceiling of
   its day is refused as it is proposed, by the same rule, against the
   ceiling its verdict date reads.

## How it meets the rest

| Part | Today | With rulebooks |
|---|---|---|
| the mandates design (v12) | a legal mandate, issued by the jurisdiction pack, `policy.legal` keyed by form | the same, keyed by rulebook; only a law grants; a standard requires, as a constraint on the org's policies. Mandates say who may; constraints what anyone may: RBAC's constraints beside its assignments ([glossary](glossary.md)) |
| the jurisdiction record | one row, a build input, its hierarchy country, state, locality | unchanged: it names the org's jurisdiction rulebooks, each level one |
| the feats' jurisdiction files | `models/jurisdictions/<code>.ts`, merged by level, refused at install where the country lacks one | kept as the jurisdiction rulebooks' files; a form's or a standard's values beside them in `models/rulebooks/<id>.ts`; the install check reads the rulebooks the org complies with |
| legal forms | `policy.form`, `policy.default`: the law's procedures, mandates, rights and rules, and cella's practice | a form is a rulebook; its defaults that state a law become its rules, the rest cella's practice a template carries, as the approved design moves them |
| the template generator | `form`, `kind`, `size`, `books` | `form` names the registered rulebook; "a template never loosens the law's floors" becomes checkable: the generator's test refuses a template whose policies loosen a value of a rulebook its form refines; adopting a standard later prefills its motion as a template does |
| standards at the edges | codecs, importers, exports and delivery drivers speak a format | unchanged: a format is a standard cella speaks, a rulebook one it complies with; a rulebook may require a format from a day, as France's e-invoicing does, and the codec stays at the edge |
| rule policies | a rule's ordered value declares which way is stricter | the same direction combines two rulebooks' values, and holds an org's policy to them |

## The questions, proposed

Each fork below is marked proposed for the operator; the design is
built on its (a).

1. **The name.** (a) *rulebook*, coined, for each source, and
   *compliance* for the system; (b) another word the operator names.
2. **How a standard is adopted.** (a) a policy of the root circle, of
   the kind `compliance`, so a motion adopts, protects and ends it; (b)
   a command of its own, as an install is.
3. **What a standard may grant.** (a) nothing: only a law grants, a
   standard requires, and the org grants by its own motion; (b) a
   standard grants as a law does, from its adoption.
4. **How two that disagree combine.** (a) a rule is set aside only by
   a law refining it, by name, and the more specific rulebook wins only
   where a law refines a law; a standard, refining a law or not, sets
   nothing aside, its ordered values held to the law's, the stricter
   binding, and its unordered values refused at adoption where they
   differ from a law's or another standard's; (b) an order of the
   rulebooks the org sets by policy.
5. **The GDPR's place.** (a) an `EU` rulebook, which `FR` and `ES`
   refine, holding its legal mandates once; (b) each country's
   rulebook keeps its own copy, as both packs do today.

## What the build would change

Once the operator approves it, increments in order, each landing with
`cella check` green; none adds a recurring cost:

1. **The catalogue.** `cella.rulebook`, made by `cella registry` from
   the jurisdiction files and the forms, with `EU`, `coop-fr` and
   `sarl-fr`; `cella registry --view <id>`; the check refusing a cycle.
2. **Compliance.** `circle.complies(rulebook, day)`, reading the
   jurisdiction record and the founding's form, nothing adopted yet.
3. **Constraints `by` a rulebook.** The builder's `by`, its guard's
   compliance test and its words; the conformance test generating an
   org complying and not; art. 14's rule, the held stream rebuilt on
   it.
4. **Values by rulebook.** `models/rulebooks/<id>.ts` and
   `cella.rulebook_data`, the merge of what the org complies with.
5. **The legal mandates by rulebook.** The mandates design's
   `policy.legal` keyed by rulebook, the GDPR's moved to `EU`; built
   with that design's increment 6.
6. **A standard by motion.** The `compliance` kind of policy, its copy,
   its early refusals, and its page; `esus-fr` its first, with its pay
   ratio.
7. **Required mandates.** The refusal of a motion ending the last
   mandate a rulebook requires.

## The docs diff, proposed

Not applied by this change:

- **architecture.md**: [policies](architecture/policies.md) gains the
  kind `compliance`; [rules, enforced
  twice](architecture/record-changes.md#rules-enforced-twice) gains `by`; [jurisdictions
  in the feats](architecture/locales.md#jurisdictions-in-the-feats) says a
  jurisdiction is one kind of rulebook and a feat keeps values per
  rulebook; [the interest cap](architecture/locales.md#the-interest-cap) names
  `coop-fr`; [every power from a
  mandate](architecture/commands.md#every-power-from-a-mandate) keys
  `policy.legal` by rulebook.
- **forms.md**: a form is a rulebook, refining its jurisdiction or the
  forms it is made of; `coop-fr` and `sarl-fr` are named.
- **glossary.md**: *rulebook*, *compliance*, *constraint*, *required
  mandate*.
- **circle's index.md**: `circle.complies` and the compliance page.
- **account's index.md**: the ceiling refuses by `coop-fr#art-14`.

## Sources

- Cella: [architecture](architecture.md) (the jurisdiction record,
  jurisdictions in the feats, the interest cap, standards, policies,
  rules enforced twice, guards, every power from a mandate),
  [legal forms](forms.md), [the template
  design](26-12-07-templates.md), [glossary](glossary.md),
  [account](../../apps/org/feats/account/index.md) (the TMO and the
  ceiling).
- The streams: *Every power comes from a mandate, and the packs hold
  the law's as legal mandates*; *A capital's interest above art. 14's
  ceiling is refused at the assembly that applies it*, held for this
  design; *Standards meet cella at its edges*.
- The law, the lane's reading, unreviewed: loi n° 47-1775 art. 14; loi
  n° 78-763; Code de commerce art. L223-18; Code du travail art.
  L3332-17-1; ANC regulation 2014-03; California Corporations Code
  § 12451; GDPR art. 16 and 17. ISO 9001:2015, by its clauses on
  internal audit and management review.
