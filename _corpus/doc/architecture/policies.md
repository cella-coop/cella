+++
title = "Policies"
updated = 2027-01-01
+++

# Policies

A **policy** is one binding sentence a circle adopted by motion. It is of
one of three kinds: a **mandate**, who may do something; a **rule**, what
else the org agreed; a **procedure**, how a circle decides. Its legal
wording is the sentence that binds, each value in it marked once by a
name, `{name: value}`:

```text
Associations and small coops pay the solidarity rate, {rate: 20 %} below the rate card
```

The value's type is how it is written: `3 000 €` or `3 000 EUR` an amount in the minor units of its currency,
`20 %` a share, `2026-01-01` or `1 January 2026` a day, `10` a number; a
value named `role` or `power`, or ending so, a role's or a power's id;
anything else text. A policy may carry a friendly wording beside the
legal one, in plain words, which never binds and marks no value, so a
value exists once.

A **rule**'s value that is ordered, an amount, a share, a day or a number,
declares which way is stricter after a bar, `| more is stricter` or
`| less is stricter`, so a policy that tightens a rule can be told from
one that loosens it; a text, a role or a power has no order and declares
none. A rule's ordered value with no direction is refused when its
motion is proposed and again when it is adopted. The direction is in the
legal wording and the register (`policy.value.stricter`), never in the
sentence as it reads:

```text
Each associate subscribes at least {account_minimum: 20 | more is stricter} shares
```

A rule may mark no value, and then binds by people's judgement alone: no
guard reads it.

**The register** is org's core library `policy` (`core/feats/policy`), with
its schema `policy` ([its doc](../../../apps/org/core/feats/policy/index.md)). It
keeps every policy: its circle and kind, its wordings, its values, the
motion and the command of it that adopted it, by which it is named
(`m-2026-013/1`), the day it applies from, the day it ends, the
policy it replaces, the motion's command that ended it, the procedure
by which alone it is changed, if it names one, and the default policy it
takes, if any; and the legal forms cella offers. It is a
core's, as the notary is, so it knows no feat: a motion is named by its
id, and no foreign key leaves the schema. Unlike the notary, it has rows
written at run time, and two functions write them all, `policy.adopt`
and `policy.end`, which run with their owner's rights and which only the
app may call, inside the write of the command that adopts or ends the
policy; its tables are state tables, so the notary's trigger refuses a
row outside a write. A slice's SQL may read the register's
policies and values, never `policy.wording`, which `cella check feats`
refuses and the guards role is granted nothing on. A guard may quote a
policy in the reason it refuses, by `circle_policy.says(id)`, the
sentence as it reads to whoever may read it, and decides by its own
columns alone.

**Adoption** is a command a motion carries, `policy` in `motion.carries`,
which the motion feat registers itself, since a policy is a sentence a
circle adopts and only its circle's motion may adopt it: proposed with
its kind and wordings, checked sound as the motion is proposed
(`motion.asks`), and carried out once the motion passes as the motion
feat's `motion:policy:adopt`, which cites the motion. The policy is its
motion's circle's, applying from the day the command names or the verdict
date, whichever is later. A policy replacing another of its circle and
kind ends that one the day it applies. **Ending** one is a command too,
`end` in `motion.carries`, carried out as `motion:policy:end`: a motion
of the policy's circle ends it on the verdict date.

**A protected policy** names the procedure by which alone it is replaced
or ended, its adoption's `protected` argument, which the register keeps
by the procedure's name (`policy.policy.protected`). A motion that
replaces or ends it is refused, as it is proposed and again as its command
is carried out, unless it is decided by that procedure or a stricter one,
and its refusal says which it needs. A procedure is at least as strict as
another when every count that passes by it passes by the other too: the
same method and roll, a quorum and a share no lower, and every veto the
other gives (`motion.as_strict`,
[protected policies](../../../apps/org/feats/motion/index.md#protected-policies)).
A policy naming a procedure looser than the one its own motion is decided
by would protect it from nothing, and is refused; one stricter, or one
neither stricter nor looser, protects it. The mandates taking a form's open defaults, and mandates
that hand out mandates (granting, revoking and seating), start
protected: Lanterne's founding motion adopts them protected by its
extraordinary assembly's procedure, so a motion ending its members'
mandate to draw on their account is decided by it. A legal mandate is
no policy: the law's, by the pack of the org's legal form, no motion
adopts, replaces or ends it ([legal forms](../forms.md)).

**A motion's requirements are the procedures on its mandate's chain**,
never one the motion chooses. A procedure rides on a mandate, a value of
its policy (`{procedure: ordinary}`), and passes down the chain to every
mandate issued under it: what a mandate's chain asks is the nearest
procedure stated on it, the mandate's own or else what its parent's
chain asks, and a mandate stating one states one at least as strict as
what its parent's chain asks, so the nearest is as strict as every
procedure on the chain. Each command a motion carries acts under the
collective mandate its circle holds for the command's power, the first
standing; a motion's requirements are what the chain of each asks, and
the procedure protecting each policy it replaces or ends. It is decided
by the one of them as strict as all the others, or by its circle's
procedure where none asks one, whatever its proposal names; one whose
requirements no one of them meets, as consent beside a majority, is
refused (`motion.required`,
[motion](../../../apps/org/feats/motion/index.md#circles)).
A procedure may consult a circle (`{consult: coordination}`): a motion
decided by it closes only once someone seated in that circle has said
something on its deliberation, where the consulted circle's seats speak
as its own do
([the roll](../../../apps/org/feats/motion/index.md#the-roll)).

**A legal form supplies default policies** ([legal forms](../forms.md)). A
form, a SCOP SARL in France first, is a set of ready-made policies the
register keeps (`policy.form`, `policy.default`), each with the law it
states, by its article, or none where it is cella's practice, and the
day a coop lawyer reviewed it, empty for every one until the pilot. A
policy **takes** a default, its adoption's `takes` argument
(`policy.policy.takes`), only worded and protected as the default reads:
the register refuses one that differs, and the motion feat refuses it as
the motion is proposed. An org takes its form's defaults at founding,
as Lanterne's founding motion does, and **leaves** one by motion,
replacing the policy that takes it with one that takes none, or ending
it. The register reads each default's standing in a circle,
`policy.standing`: taken, updated (cella has since changed its wording),
left, by the motion's command named, or not taken. A form changes only
with cella, which offers its defaults again (`policy.offer`); an update
changes no policy, so a default taken stands as updated until a motion
takes the new wording, and a default left stays left, never silently
restored. The circle's page, the motion's page and the statutes show
every default the org left and by which motion. Cella offers the
forms; it never chooses one.

**Values bind where they are read.** The feat that reads a kind of
policy copies its values into typed rows of its own as the policy is
adopted, on the same verdict date, so a guard reads a real column, never
the sentence: a feat's write the adoption calls, or carries once it
settles, through the graft joining that feat to `motion`. A guard never parses a wording, and reads the
register only to know which policies are in force. So a procedure policy's
method, share, quorum and ballot are copied by the motion feat into
`motion.procedure`, which a motion is counted by
([procedures](../../../apps/org/feats/motion/index.md#procedures)); the
procedures a scope starts with, consent, majority, two thirds and
election, are built in, and name the policy that adopts them once their
scope's root does, and no other circle's policy. A mandate policy's grantee, a role, a circle's members or a circle, power, limit
or budget and procedure are copied by core into `circle.mandate`, which
`circle_person.may` reads for a role's or a circle's members' and the motion feat for a
circle's, through the motion feat, whose adoption
and ending of a policy are the motion feat's with core's copy
in the same write
([mandates](../../../apps/org/core/feats/circle/index.md#mandates)). A
legal mandate is no policy and has no copy: the form's pack enacts it
into `policy.legal`, which core's graft circle-policy maps to its
grantees for `circle.legal(day)`, and `circle_person.lawful` reads
beside the mandates
([legal mandates](../../../apps/org/core/feats/circle/index.md#legal-mandates)).
A new circle's default mandate bundle is read from `circle.mandate`'s rows: the mandate
policies of the assembly on the members of every circle, who read
their circle's records, and on the roles every circle has (`*`), which
act on them, by `{scope: own}`, so an org changes the template by adopting and ending
such policies, and a circle created by motion holds its own copy of the
bundle in force that day, which its creation's entry carries, so a
later change of the template reaches only the circles created after it. Open books is one mandate
policy of the assembly, `read` on the members of the assembly with no scope
([the default bundle](../../../apps/org/core/feats/circle/index.md#the-default-bundle)),
and one rule of the assembly marking its disclosure values,
`disclosure_contributors`, `disclosure_largest` and `disclosure_two`,
which core copies into `circle.disclosure` in the same write, as it does
a mandate's, and the analytics port reads: what of the totals of
members' figures every member reads, and what is withheld
([open books](../../../apps/org/core/feats/circle/index.md#open-books)). No
contract fixes those values; an org that adopts no such rule shares no
such total beyond its readers' own rights.

A rule whose values are named for a feat, as `account_minimum`, is that
feat's to read, and marks every value the feat reads of it. The capital's
terms are the account feat's rule (`account_share`, `account_minimum`,
`account_instalments`, `account_delay`, `account_repayments`, and the
highest rate of interest on capital, `account_interest`, which a rule
may leave out), copied into `account.terms`; the work share's terms the
returns feat's (`returns_salary`, `returns_hours`,
`returns_equal`, `returns_capital`, and `returns_interest`, the
rate terms adopted before the capital's held it carry, read through
`account-returns` only for a year no capital terms set one), copied
into `returns.terms`. The adoption's own write reaches only the grafts of
the feats that carry it out, so these are copied by a reaction: once the
adoption settles, the graft joining the feat to `motion`
(`account-motion`, `motion-returns`) carries the feat's own write,
`account:terms:adopt` or `returns:terms:adopt`, which cites the motion
and copies the values on the same verdict date. So that no rule is
adopted whose values its feat would refuse, the same graft's guard on
the proposal checks them as the feat does (`account.terms_flaw`,
`returns.terms_flaw`). Terms are replaced by later terms, never ended,
since an org always has its terms.

**The statutes are the org's policies in order**, generated and never
written. A document may be generated from a circle's policies
(`document.generated`): its template is the fixed text of the org's
legal form, with a `policies` block where they read, and each policy of
the circle in force reads there in its legal wording as it reads, a
replacement where the policy it replaces read; a `departures` block
reads, one line each, every default of its form the circle left or
never took, and the motion's command that left it. The statutes are the
assembly's. A policy's adoption or ending writes no document, since
only the grafts of the feats carrying it may extend it; once it settles,
`document-motion` carries the document feat's `document:document:generate`,
which cites the motion, generates the document from the policies in
force on the day the change applies, and saves and adopts it as a new
version in one write, whose log entry commits to the version's hash.
So the statutes are frozen at each adoption, and every earlier version
still reads. The document feat's guard holds the version to the
register: every policy of the circle in force that day reads in it, and
no other of its policies. A generated document is never edited,
versioned or adopted by hand
([generated documents](../../../apps/org/feats/document/index.md#generated-documents)).
Minutes, contracts and letters stay ordinary documents, edited and
adopted as their own text.

A circle's page lists its policies in force, each as its legal wording
reads, with the motion that adopted it and its days (the motion feat).
A row-level policy, which says which rows a reader sees
([SQL](sql.md)), is always called that, and is never a policy.

## Templates

**A template is a motion's actions, generated.** The motion feat's
generator builds an org's template from four parameters: its legal
form, its kind, its size, and whether it keeps its books in cella from
its founding. A template is an ordered list of motion actions of the
kinds `motion.carries` registers, named by the generator's version and
those parameters, `scop-sarl-fr/worker/small/later@1`, and hashed, the
BLAKE3 of the list as canonical JSON, so the same parameters at the
same version and the same defaults give the same list and the same hash
on every run. The generator refuses a combination it lacks, naming the
parameter and what the form offers
([the generator](../../../apps/org/feats/motion/index.md#templates)).

- **Its policies take defaults**: each policy a template carries takes
  a default of its form at its wording, the law's and cella's practice
  alike ([legal forms](../forms.md)), so `policy.standing` says where an
  org left it, but a medium org's coordination circle arranging its
  own features, which names a circle no other org has. Its installs,
  circles and roles are the org's state once carried out.
- **No person, no class**: a template names no person and grants no
  support; its grants are mandates on a circle, a role or the members
  of the root circle, to whom it grants each open default until the
  template work says otherwise; it carries none of the form's legal
  mandates, which are the law's.
- **The founding names it**: the founding names the template its
  founding motion started from, if any, by the generator's version, its
  parameters and its hash, and its guard refuses one whose parameters
  name another form than the founding's
  ([trust](../trust.md#one-server)).
- **Adopted later by one motion**: an org founded from no template, or
  an older version, proposes from one in its root circle, of the form
  its founding names and no other; the template is expanded against the org's state, an action already in force
  dropped and a policy it would replace named in `replaces`, and the
  motion names the generator's version, the parameters and the hash of
  the expansion it was offered. Members amend it as any motion.
- **An adoption reads as one grouped change**: every action a motion
  carries cites it, so the motion's page shows the template it started
  from and, once closed, every entry its close carried, in order: one
  grouped change, with no entry kind of its own.
- **A new version changes no org**: a release that changes the
  generator gives it a new version; what an org adopted stands.

## Settings

A **setting** is a value an org or a circle sets for itself, never one
person: whether its comments take reactions is the first. Settings are
the one sanctioned use of a registry for what slices offer, and it is
used sparingly: core circle keeps `circle.setting`, the settings slices
register by `circle.register_setting(name, default, owner)`, a name
the slice's that registered it first and refused to any other, even
the later of two registering it at once, the refusal asking for another
name, and each
circle's value of each, which a circle inherits from the assembly, the
root, where it sets none, the assembly's being the org's. A value
changes by a rule the circle adopts by motion, its value marked as
every rule's is, and core's graft joining the circles to the register,
circle-policy, copies it into the circle's row at adoption, so a guard
reads `circle.setting_of(circle, name)` and never a policy's wording
([circle](../../../apps/org/core/feats/circle/index.md#settings)). A slice
offers a setting only where the operator ruled one; a preference of one
person is no setting.
