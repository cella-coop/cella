+++
title = "Legal forms"
updated = 2026-12-28
+++

# Legal forms

A **legal form** is a kind of coop the law of a region knows, such as a
SCOP SARL in France, a cooperativa de trabajo asociado in Spain, a
worker cooperative corporation in California, a co-operative society in
Great Britain or a worker cooperative in Quebec, and in cella a set of
ready-made policies, its
**default policies**: the rights the law gives, the procedures it asks,
the rules with the law's floors, and the mandates and rights cella
suggests where no law speaks. Cella offers the forms; a coop chooses
one, and cella makes keeping to it easy without choosing for it. The
register keeps each form and its defaults (`policy.form`,
`policy.default`, [the register](../../apps/org/core/feats/policy/index.md)).

**Every sentence here that states the law is the building lane's
reading, not settled law.** The sources below are its reading of loi
n° 47-1775 of 10 September 1947, loi n° 78-763 of 19 July 1978, the Code
de commerce and the GDPR, through the permission study of 1 November
2026, with Légifrance and EUR-Lex only partly reachable from the box,
and of Spain's Ley 27/1999 of 16 July, de Cooperativas, through the
BOE's consolidated text, of California's Corporations Code, its
Cooperative Corporation Law (§12200 ff.), through california.public.law,
the legislature's own site refusing the box, and of the UK's
Co-operative and Community Benefit Societies Act 2014 and the UK GDPR,
through legislation.gov.uk's revised text; Quebec's form states no
law at all, every default of it cella's practice; each waits on a coop lawyer's review before
the pilot. The register
says so of each default: `policy.default.reviewed` is the day a lawyer
reviewed it as it reads, cleared when cella offers it again with
another wording, kind, protection or source, and is empty for every
default today.

## Defaults

A default policy has an id, its form's and its own (`scop-sarl-fr:ordinary`),
a kind, a legal wording with its values marked, perhaps a friendly one,
perhaps the procedure that alone changes it, and where it comes from:
the law it states, by its article, or none, where it is cella's
practice. A default names no circle: every one is the root's, the
assembly's, and a collective mandate in it names the assembly as the
form's founding makes it.

**Taking.** A coop takes a default by adopting a policy that takes it,
the policy action's `takes`, worded and protected as the default reads:
a motion that takes one worded otherwise is refused as it is proposed
and again as it is carried out, saying so. A coop takes its form's
defaults at founding; Lanterne's founding motion takes the SCOP SARL's.

**Leaving.** A coop leaves a default by motion: one that replaces the
policy taking it with a policy that takes none, or ends it. Each
default stands one of five ways in a circle that took any of its form's
(`policy.standing`):

- **taken**: a policy in force takes it as it reads now;
- **updated**: a policy in force takes it, but cella has since changed
  the default's wording;
- **left**: the last policy that took it was replaced by one that takes
  none, or ended, by the motion's action named;
- **lapsed**: the last policy that took it ended by its own until, on
  that day, and no motion left it;
- **not taken**: no policy of the circle ever took it.

**Updates.** A form changes only with cella, which offers its defaults
again in a release (`policy.offer`). An update changes no policy, since a
policy changes only by motion: a default taken stands as updated until a
motion takes its new wording, replacing the policy that took the old one.
The register keeps every wording each default was offered with and the
day it was offered: a policy takes the wording in force on its verdict
date, so a motion carried today takes the newest, and the log of a coop
that took a default before cella changed it folds, as it was carried,
into a fresh database that holds the new wording.
A default left stays left: no update restores it, and only a motion
that takes it again does, in the open.

**Where it shows.** The circle's page marks each of its policies that
takes a default, and lists every default it left or never took, each
with the motion that left it ([motion](../../apps/org/feats/motion/index.md#circles)).
A motion's page says the default each policy it adopts takes, and each
default it leaves ([the motion feat](../../apps/org/feats/motion/index.md)).
The statutes say, after their policies, every default the coop left
and by which motion ([generated documents](../../apps/org/feats/document/index.md#generated-documents)).

## SCOP SARL, France

`scop-sarl-fr`, a société coopérative et participative that is a société
à responsabilité limitée à capital variable, in France
(`core/feats/policy/server/drivers/pg/002-scop-sarl-fr.sql`). Its assembly is the circle
`ag`. Every default stating the law is unreviewed.

| Default | Kind | Says | Comes from |
|---|---|---|---|
| `consent` | procedure | a motion passes if no one on its roll objects | cella |
| `majority` | procedure | a motion passes with more for than against | cella |
| `two-thirds` | procedure | a motion passes with two thirds of the votes cast | cella |
| `election` | procedure | a person is elected by a majority, by secret ballot | cella |
| `ordinary` | procedure | the ordinary assembly: a majority of the votes cast, a quorum of a quarter of the associates | Code de commerce art. L223-29; loi n° 47-1775 art. 4, one member one vote |
| `extraordinary` | procedure | the extraordinary assembly, which amends the statutes: two thirds of the votes cast, a quorum of half | Code de commerce art. L223-30; loi n° 47-1775 art. 4 |
| `propose` | mandate | every seat proposes and closes its circle's motions | cella |
| `discuss` | mandate | every seat discusses its circle's motions | cella |
| `read` | mandate | every seat reads its own circle's records, so a coop's founders read their assembly's from its founding | cella |
| `admit-member` | mandate | the assembly admits members, by motion | loi n° 47-1775 art. 7 |
| `suspend-member` | mandate | the assembly suspends a member, by motion | cella |
| `exclude-member` | mandate | the assembly excludes a member, by motion | loi n° 47-1775 art. 7; Code de commerce art. L231-6 |
| `erase-own-data` | right, protected | every person who has left erases their own personal data, within the holds the law keeps | GDPR art. 17 |
| `adopt-policy` | mandate, protected | the assembly adopts policies, the statutes' among them | Code de commerce art. L223-30 |
| `end-policy` | mandate, protected | the assembly ends policies | Code de commerce art. L223-30 |
| `approve-distribution` | mandate | the assembly approves a year's distribution | loi n° 47-1775 art. 8; loi n° 78-763 art. 33 |
| `adopt-document` | mandate | the assembly adopts a document's version | cella |
| `seat-member` | mandate, protected | the assembly gives and ends seats | cella |
| `create-circle` | mandate | the assembly creates a circle, by motion, which holds the default bundle from that day | cella |
| `amend-circle` | mandate | the assembly changes a circle's name, purpose or procedure, by motion, its id kept, and makes and changes its roles | cella |
| `arrange-features` | mandate | the assembly arranges the coop's layout of features at the root, and which of its groups and features any circle shows, by motion; a circle may be given it over itself, to choose what it shows | cella |
| `withdraw-membership` | right, protected | every member withdraws from the coop by their own action | Code de commerce art. L231-6 |
| `keep-profile` | right, protected | every person keeps their own profile | GDPR art. 16 |
| `keep-devices` | right, protected | every person enrols and revokes their own devices | cella |
| `keep-agents` | right, protected | every person grants, renews and revokes the mandates of the agents they answer for | cella |
| `upload-file` | right, protected | every person uploads a file | cella |
| `accept-invitation` | right, protected | every person takes up their invitation | cella |
| `file-record` | right, protected | every person files a record of their own | cella |
| `mark-read` | right, protected | every person marks an adopted text read | cella |
| `record-import` | right, protected | every person records an import of their own | cella |
| `draw-account` | right, protected | every member draws on their own account | cella |
| `spread-capital` | right, protected | every member spreads what they owe for their shares | cella |
| `mark-attendance` | right, protected | every member marks their own attendance | cella |
| `save-report` | right, protected | every member saves a report of their own | cella |
| `log-time` | right, protected | every employee logs their own time | cella |
| `claim-expense` | right, protected | every employee claims their expenses | cella |
| `apply-membership` | right, protected | every employee employed a year applies to join, and the assembly must rule on it | loi n° 78-763, as the CG Scop's model statutes put it |
| `work-share` | rule | at least 25 % of each year's surplus goes to all the employees as the work share | loi n° 78-763 art. 33 |
| `reserves` | rule | at least 15 % of each year's surplus goes to the reserves | loi n° 78-763 art. 33 |
| `human-only-votes` | rule | only a person, never an agent, votes | cella |
| `human-only-approvals` | rule | only a person approves or refuses | cella |
| `human-only-payments` | rule | only a person makes a payment | cella |
| `human-only-employment` | rule | only a person hires or opens a candidacy | cella |
| `human-only-membership` | rule | only a person decides who is a member | cella |
| `open-books` | mandate | the members of the assembly read every circle's records | cella |
| `disclosure` | rule | open books shares a total of members' own figures only past the disclosure study's thresholds | cella |

The last seven are cella's practice beside the law, and a coop takes
them as it takes any default: the five human-only rules keep agents out
of what only a person decides
([human-only commands](architecture/agents.md#human-only-commands)), and open
books and its disclosure rule open the coop's records to every member.
The templates cella generates take those their parameters call for
([templates](architecture/policies.md#templates)); a coop founded without one
takes them or not, as Lanterne's founding takes all seven.

Every protected default is protected by `extraordinary`. The right to
withdraw is worded on every person, `{right: person}`, since the
withdrawal ends the membership on its own verdict date: the guard that
the membership is the actor's own, active or suspended until then, is
the membership feat's, so only a member withdraws. The right to erase
is every person's too: the membership feat's guard holds it to one's
own data, once one has left, and the notary keeps restricted what the
law keeps (GDPR art. 17(3)(b) and (e);
[personal data](trust.md#personal-data)). The right to apply is every
employee's: the application is the applicant's own, by the membership
feat's guard, made once they have worked a year, by the
employment-membership graft's, and puts the motion to admit them to the
assembly in the same write, by membership-motion's, so the
assembly must rule on it as it rules on any motion. The year is the
guard's and not a value of the policy's: a coop that rewords it changes
no guard ([the membership feat](../../apps/org/feats/membership/index.md)). A rule's
values are named for no feat, so no guard reads them: they bind by the
members' judgement, as the law's floors do until a feat reads them.

Not yet defaults, since the law's reading of them is not settled: the
cap on the interest capital earns (loi n° 47-1775 art. 14), the
employee associates' 65 % of the votes and 51 % of the capital (loi n°
78-763 art. 3 bis, found only in secondary sources), and the repayment
of a departed associate's shares within five years (loi n° 47-1775 art.
18; loi n° 78-763 art. 42). The capital's and the work share's terms are
each coop's own rules, read by the account and returns feats.

## Cooperativa de trabajo asociado, Spain

`cta-es`, a sociedad cooperativa de trabajo asociado under Spain's state
law of cooperatives, Ley 27/1999 (arts. 80 to 87 for its kind), which
governs a coop working in more than one region, or in none with a law of
its own (`core/feats/policy/server/drivers/pg/004-cta-es.sql`). Its id is
the building lane's coinage. Its assembly, the asamblea general, is the
circle `ag`, one member one vote (art. 26.1). Every default stating the
law is unreviewed. It offers the SCOP SARL's defaults that are cella's
practice, worded alike, and these apart:

| Default | Kind | Says | Comes from |
|---|---|---|---|
| `ordinary` | procedure | the assembly: more than half of the votes cast, a quorum of half the members on its roll | Ley 27/1999 art. 23 and 28.1 |
| `extraordinary` | procedure | the assembly that amends the statutes: two thirds of the votes cast, the same quorum | Ley 27/1999 art. 28.2 |
| `admit-member` | mandate | the assembly admits members, by motion | cella |
| `exclude-member` | mandate | the assembly excludes a member, by motion | cella |
| `adopt-policy` | mandate, protected | the assembly adopts policies, the statutes' among them | Ley 27/1999 art. 21.2 |
| `end-policy` | mandate, protected | the assembly ends policies | Ley 27/1999 art. 21.2 |
| `approve-distribution` | mandate | the assembly approves the year's accounts and what its surplus goes to | Ley 27/1999 art. 21.2 |
| `withdraw-membership` | right, protected | every member withdraws from the coop by their own action | Ley 27/1999 art. 17 |
| `apply-membership` | right, protected | every employee employed a year applies to join, and the assembly must rule on it | cella |
| `reserves` | rule | at least 20 % of each year's cooperative surplus goes to the compulsory reserve fund | Ley 27/1999 art. 55 and 58.1 |
| `education-fund` | rule | at least 5 % of each year's cooperative surplus goes to the education and promotion fund | Ley 27/1999 art. 56 and 58.1 |

Its quorum of half the members is the law's on an assembly's first
call; on its second call the law asks a tenth of the members, or a
hundred (art. 23). A motion has one call, so the default asks the first
call's quorum of every assembly, stricter than the law by choice, and a
coop that wants the second call's adopts its own procedure by motion.
It has no work share: Spain's law sets no share of the surplus for the
employees, and what returns to the members, the cooperative return, is
each coop's statutes' (art. 58.4). The law gives admitting and excluding
a member to the governing council, the consejo rector (art. 13 and 18),
which no default seats, so the assembly holds both until one does. Not
yet defaults: the cap on the interest capital earns, the legal rate plus
six points (art. 48.2), and the repayment of a departed member's
contributions (art. 51).

## Worker cooperative corporation, California

`worker-coop-ca`, a cooperative corporation under California's
Cooperative Corporation Law, the Corporations Code from §12200, whose
articles elect to be governed as a worker cooperative (§12310.5): its
patrons are its worker-members, its patronage the work they do
(§12243(b)), and at least 51 % of its workers are worker-members or
candidates (§12253.5)
(`core/feats/policy/server/drivers/pg/005-worker-coop-ca.sql`). Its id
is the building lane's coinage. Its assembly, the members' meeting, is
the circle `ag`, one member one vote (§12404), none by proxy (§12405).
Every default stating the law is unreviewed. It offers the SCOP SARL's
defaults that are cella's practice, worded alike, and these apart:

| Default | Kind | Says | Comes from |
|---|---|---|---|
| `ordinary` | procedure | the members' meeting: a majority of the votes cast, a quorum of a third of the members on its roll | Corporations Code §12224 and §12462 |
| `extraordinary` | procedure | the members' meeting that amends the articles and bylaws: two thirds of the votes cast, a quorum of half | cella |
| `admit-member` | mandate | the members admit members, by motion | cella |
| `exclude-member` | mandate | the members expel a member, by motion | cella |
| `adopt-policy` | mandate, protected | the members adopt policies, the articles' and bylaws' among them | Corporations Code §12330(b) and §12502(a) |
| `end-policy` | mandate, protected | the members end policies | Corporations Code §12330(b) and §12502(a) |
| `approve-distribution` | mandate | the members approve a year's distribution | cella |
| `withdraw-membership` | right, protected | every member resigns at any time by their own action | Corporations Code §12430(a) |
| `apply-membership` | right, protected | every employee employed a year applies to join, and the members must rule on it | cella |
| `erase-own-data` | right, protected | every person who has left erases their own personal data | cella |
| `keep-profile` | right, protected | every person keeps their own profile | cella |

The law's quorum is the lesser of 250 members or a twentieth of the
voting power, and a bylaw may set another (§12462(a)); where it is under
a third, a regular meeting that fewer than a third attend votes only on
matters its notice named (§12462(b)). A motion carries no notice the law
would count, so the default asks a third, the quorum below which that
limit binds, stricter than the law by choice; a coop that wants the
law's adopts its own procedure by motion. The law also asks that the
votes for make a majority of the quorum (§12224), which no procedure
marks yet. It asks no more than the members' approval to amend the
articles, after the board's (§12502(a)), or the bylaws (§12330(b)), so
two thirds and a half's quorum is cella's practice, worded as Spain's
extraordinary assembly is, and a coop may adopt the law's.

The law gives the corporation's affairs and powers to its board of
directors, at least three (§12331(a), §12350), which no default seats:
the members' meeting holds what the board would decide, admitting
members, whose consideration the board sets (§12400), and approving a
year's distribution among them, until a coop seats one. It sets no floor
on the surplus, so the form offers no rule; what returns to the
worker-members by their patronage is each coop's (§12201, §12243(b)).
California's privacy law binds a business only past thresholds a small
coop does not reach (Civil Code §1798.140(d)), so the rights to erase
and to keep one's profile are cella's practice, worded as the SCOP
SARL's. Not yet defaults: the fair procedure the law asks to expel or
suspend a member, fifteen days' notice and a hearing five days before
it takes effect (§12431(c)); the notice of a members' meeting, ten days
or, for one of worker-members alone given in person, 48 hours (§12461(a));
a capital account cooperative's accounts (§12317); and the ceiling on
the distributions the capital earns in a year, 15 % of what was
contributed to it (§12451), which is account's data for `US-CA` and
not a policy ([account roles](architecture/locales.md#account-roles)).

## Co-operative society, Great Britain

`society-gb`, a society registered by the Financial Conduct Authority as
a bona fide co-operative under the Co-operative and Community Benefit
Societies Act 2014 (s. 2), which registers a society with at least three
members and its registered office in Great Britain
(`core/feats/policy/server/drivers/pg/007-society-gb.sql`). Its id is
the building lane's coinage. Northern Ireland registers its societies
under an act of its own, which the form does not state. What the Act
calls the society's rules are its statutes, and its name ends in
"Limited" (s. 10). Its general meeting is the circle `ag`, one member one
vote. Every default stating the law is unreviewed. It offers the SCOP
SARL's defaults that are cella's practice, worded alike, and these apart:

| Default | Kind | Says | Comes from |
|---|---|---|---|
| `ordinary` | procedure | the general meeting: more than half of the votes cast, a quorum of half the members on its roll | CCBS Act 2014 s. 14, matter 5 |
| `extraordinary` | procedure | the general meeting that amends the rules: two thirds of the votes cast, the same quorum | CCBS Act 2014 s. 14, matter 5, and s. 16 |
| `admit-member` | mandate | the general meeting admits members, by motion | cella |
| `exclude-member` | mandate | the general meeting excludes a member, by motion | cella |
| `adopt-policy` | mandate, protected | the general meeting adopts policies, the society's rules among them | CCBS Act 2014 s. 14, matter 5, and s. 16 |
| `end-policy` | mandate, protected | the general meeting ends policies | CCBS Act 2014 s. 14, matter 5, and s. 16 |
| `approve-distribution` | mandate | the general meeting approves the year's accounts and how its profits are applied | CCBS Act 2014 s. 14, matter 12 |
| `withdraw-membership` | right, protected | every member withdraws from the society by their own action | CCBS Act 2014 s. 14, matter 11 |
| `erase-own-data` | right, protected | every person erases their own personal data once they have left | UK GDPR art. 17 |
| `keep-profile` | right, protected | every person keeps their own profile and contact details | UK GDPR art. 16 |
| `share-cap` | rule | no member holds more than 100 000 GBP of the society's withdrawable shares | CCBS Act 2014 s. 24 and s. 14, matter 7 |

The Act sets few figures of its own: it asks a society's rules to provide
for the matters its section 14 numbers, among them how its meetings are
held and vote, how its rules change, whether its members may withdraw,
and how its profits are applied, and leaves each to the society. So the
general meeting's majorities and quorum are cella's choice, and each
default sourced to section 14 is the provision the Act asks for, worded
as cella offers it. An amendment of the rules is valid only once the FCA
registers it (s. 16): a motion adopting one is the society's decision,
and the registration that follows it is the FCA's, outside cella. It has
no legal reserve and no floors on the surplus: the Act sets none, and
what the profits go to is the society's rules' (s. 14, matter 12). The
cap on a member's withdrawable shares is the Act's, 100 000 GBP, which a
society's rules may set lower, and which binds no member that is itself
a registered society (s. 24). Not yet defaults: a special resolution,
which amalgamates societies, transfers a society's engagements or
converts it, passed by two thirds of the votes cast and confirmed by
more than half at a second general meeting held 14 days to a month
later (s. 111), since a motion has one meeting; the committee the Act
asks the rules to appoint (s. 14, matter 6), which no default seats, so
the general meeting admits and excludes members until one does; and
the annual return to the FCA within seven months of the year's end
(s. 89).

## Worker cooperative, Quebec

`worker-coop-qc`, a cooperative under Quebec's Cooperatives Act (CQLR,
c. C-67.2) whose object is to provide work for its members, its patrons
its worker-members, one member one vote
(`core/feats/policy/server/drivers/pg/008-worker-coop-qc.sql`). Its id
is the building lane's coinage. Its assembly, the general meeting, is
the circle `ag`. The building lane has not read the Act closely enough
to cite a section of it, so every default is cella's practice, its
source empty, and each is worded as California's form words it, key
for key, so the two hash alike: its procedures, the mandates of every
circle's members, the assembly's collective mandates and the rights. Like
California's, it offers no rule on the surplus: the general reserve and
the patronage refunds the Act asks of a coop wait on a reading of it, and
a coop sets them by its own rule until then. Not yet defaults: whatever
the Act asks of a general meeting's notice, of admitting and excluding
a member, of a board, and of the interest a share earns, which, once
read, is account's data for `CA-QC` and not a policy
([account roles](architecture/locales.md#account-roles)).
