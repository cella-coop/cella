+++
title = "Transaction"
updated = 2026-12-28
+++

The journal: every movement of money in the coop, as balanced
double-entry entries. An entry is a set of lines, each debiting or
crediting one account by its code; its debits equal its credits. Nothing in
the journal is ever edited or deleted: a correction is a new entry that
reverses or adjusts an earlier one. The journal is the single source of
truth for balances, which are summed from it and never stored.

## Entities

| Entity | Fields | Notes |
|---|---|---|
| entry | `id`, `date`, `label`, `currency`, `lines[]`, `corrects?` | `date` is the accounting date; `currency` the entry's, its lines' amounts in its minor units: the document's it posts, or the coop's base, which the entry's payload carries, and always the base, since every balance sums the books' minor units: an entry in another currency is refused by `in_base`, which names it and the base and says the journal is in the base until foreign exchange is built, a refusal a write returns, and the CHECK `books_in_base` behind it; `corrects` names an earlier entry of this journal |
| line | `account`, `debit` or `credit`, `person?` | amounts in positive minor units of its entry's currency; `account` is a code, as text; `person` names whose own figure the line is, where it is a person's |

A line names its account by code and holds no key into `account`; the
`account-transaction` graft resolves the code and refuses one that does not
exist. Where an entry came from (an invoice, a distribution, a payroll run)
is the producing graft's junction, not a field here: the journal records
what happened, the grafts record why.

A line that posts a person's own figure, such as a member's draw, a
payment in of their capital, its withdrawal or the shares their work
share buys, names them as its `person`: its amount is personal data of
theirs, of class `books` (`server/drivers/pg/010-personal.sql`), which the journal
shows as it shows every line, and a write's payload commits to. Erasing
them redacts it once their clock runs out, the one change a line takes.

## Account roles

What an entry posts to is named by an account role, never by a code
([account roles](../../../../_corpus/doc/architecture/locales.md#account-roles)):
this feat, and every graft that posts through it, names the role, and
`transaction.code(role)` (`server/drivers/pg/002-roles.sql`) gives its code in the
jurisdiction's chart, from the feat's jurisdiction data, refusing a role
the data does not map. A handler reads the codes it posts to the same
way, by `codes` in its api. The feat declares the roles and the data's
shape in `shared/models/jurisdiction.ts`; France fills it in
`shared/models/jurisdictions/fr.ts`, the plan comptable général's codes,
and Spain in `shared/models/jurisdictions/es.ts`, the Plan General de
Contabilidad's (Real Decreto 1514/2007), where `interest-due` and
`work-share`, the members' interest and their cooperative return owed,
are subaccounts of its `526` the data chooses, since the plan gives
them none of their own. `capital-unpaid` and `capital-called` depart
from the plan's reading too: the plan keeps capital not yet called in
`1030` and capital called and unpaid in `5580` alone, while the journal
holds the capital subscribed and called, not yet paid, apart from what
the members owe of it, so the data gives the first `1030` and the second
`5580`, their posting the same as France's. The United States fill it
in `shared/models/jurisdictions/us.ts`: no law sets their chart, so it
holds a small business's customary four-digit codes, assets in the
1000s, liabilities in the 2000s, the members' equity in the 3000s,
revenue in the 4000s and expenses from the 6000s. The US levies no VAT,
so `vat-collected` is the sales tax a sale collects, payable to the
state, and `vat-deductible` a refund of it the state owes, while
`vat-due` is a code the chart leaves free, since the US files no VAT
return and no return's clearing posts to it; `work-share`
is the members' patronage dividends payable, and `social` the payroll
taxes withheld and the employer's own. No state's or locality's code
differs from the country's. The UK fills it in
`shared/models/jurisdictions/gb.ts`: no law prescribes a chart there, so
its codes are a four-digit nominal ledger of cella's own, the building
lane's coinage, in the ranges UK bookkeeping keeps, `1` assets, `2`
liabilities, `3` capital and reserves, `4` income and `5` to `9` costs;
a society holds no legal reserve the law requires, so `legal-reserve` is
its general reserve, and `work-share` is the dividend it owes its
members of a year's profits. Canada fills it in
`shared/models/jurisdictions/ca.ts` with the United States' customary
codes: no law sets its chart either; `vat-collected` is the GST or the
HST a sale collects, `vat-deductible` the input tax credits the state
owes and `vat-due` the net tax a filed return leaves owed or owed back;
`work-share` is the patronage refunds payable, and `social` the source
deductions withheld and the employer's own. No province's code for a
role differs from the country's; Quebec, British Columbia, Saskatchewan
and Manitoba each name the accounts of the levy they stack on the GST
([taxes](#taxes)). A
country's file is its `Levels` (`@cella/org-models`), keyed by level:
the country, by its ISO 3166-1 code, whole in the shape; a state or
province, by its ISO 3166-2 code, and a locality, by its name after its
state's or its country's code and a slash, each setting only what it
changes of the level above. The registry merges the levels a coop's
record names, the most specific winning. France's codes, Spain's, the
United States', the UK's and Canada's:

| Role | What it is | France | Spain | United States | UK | Canada |
|---|---|---|---|---|---|---|
| `bank` | the bank, where money comes in and goes out | `512` | `572` | `1010` | `1200` | `1010` |
| `supplier` | what the coop owes its suppliers | `401` | `400` | `2000` | `2100` | `2000` |
| `customer` | what its customers owe it | `411` | `430` | `1200` | `1100` | `1200` |
| `sales` | what it earns by its services | `706` | `705` | `4000` | `4000` | `4000` |
| `vat-collected` | the VAT it charges, owed to the state | `44571` | `477` | `2200` | `2200` | `2200` |
| `vat-deductible` | the VAT it paid, owed back by the state | `44566` | `472` | `1250` | `2201` | `1250` |
| `vat-due` | the VAT a filed return leaves owed to the state, or owed back by it | `44551` | `4750` | `2210` | `2202` | `2230` |
| `staff` | what it owes its staff: pay, and expenses they paid | `421` | `465` | `2100` | `2220` | `2100` |
| `social` | what it owes the social security bodies | `431` | `476` | `2150` | `2210` | `2150` |
| `wages` | its staff's gross pay | `641` | `640` | `6000` | `7000` | `6000` |
| `social-charges` | the employer's social contributions | `645` | `642` | `6100` | `7010` | `6100` |
| `result` | the year's result | `120` | `129` | `3900` | `3200` | `3900` |
| `legal-reserve` | the legal reserve | `1061` | `112` | `3600` | `3100` | `3600` |
| `reserves` | the other reserves, the development fund among them | `1068` | `113` | `3700` | `3110` | `3700` |
| `work-share` | the work share owed to the staff | `424` | `5261` | `2300` | `2310` | `2300` |
| `interest-due` | interest on capital owed to the members | `457` | `5260` | `2310` | `2300` | `2310` |
| `capital` | share capital, which every capital account's code begins with | `101` | `10` | `31` | `30` | `31` |
| `capital-unpaid` | capital subscribed and called, not yet paid | `1012` | `1030` | `3110` | `3010` | `3110` |
| `capital-called` | what the members owe of the capital called | `4562` | `5580` | `1400` | `1150` | `1400` |
| `capital-repayable` | what the coop owes a departed member of their capital | `4567` | `502` | `2400` | `2320` | `2400` |
| `member-current` | members' current accounts, their draws | `455` | `551` | `2500` | `1170` | `2500` |

### Taxes

Each tax a jurisdiction levies is a levy, keyed as the [VAT core
library](../../core/libs/vat/index.md#levies) keys it. Its value-added
tax, `vat`, posts to the roles `vat-collected` and `vat-deductible`;
each levy it stacks on it names its own accounts in the data, `taxes`,
by its key: `collected`, the account a sale's tax is owed in, and
`deductible`, the one a purchase's is owed back in, or none where no
credit recovers it, so a purchase's tax of it is its cost and its bill
charges it with its category. `transaction.levy_code(levy, kind)` gives
a levy's code, its `vat` the roles' and any other's from `taxes`,
refusing a levy the data maps no `collected` account to, and a null
`deductible` where it has none; `transaction.levies()` lists each levy's
codes. Every graft that posts a document's tax posts each levy to its
own account by it, as invoice-transaction posts a sale's, and
bill-transaction and expense-transaction a purchase's.

| Province | Levy | `collected` | `deductible` |
|---|---|---|---|
| `CA-QC` | `qst`, the QST | `2210` | `1260`, input tax refunds |
| `CA-BC`, `CA-SK`, `CA-MB` | `pst`, the PST or RST | `2220` | none |

The return, `transaction.taxes`, reads what each levy's accounts moved
by month: what it `collected` on sales, what is `deductible`, owed back
on purchases, and what is `owed`, the first less the second, one row
per month and levy, each levy filed apart, the GST's to the Canada
Revenue Agency, the QST's to Revenu Québec and a retail sales tax's to
its province. A seller in British Columbia, Saskatchewan or Manitoba
collects its retail sales tax on its sales into `2220`, its own row of
the return, `collected` and `owed`; what a purchase pays of it, a bill's
or an expense's, is charged with its category as its cost and moves no
account the return reads.

## Lifecycle

An entry is posted once and is then permanent. There are no drafts in the
journal: a draft belongs to the feat that produces the entry (an invoice
before issue, a distribution before its approval).

## Commands

| Action | Label | Atomic | Why |
|---|---|---|---|
| `POST /api/transaction/post` | confluent | the caller's choice | an entry always has both sides |
| `POST /api/transaction/pay` | confluent | all or nothing | a payment to a supplier is an entry like any other |
| `POST /api/transaction/adjust` | ordered | all or nothing | a correction, named by the entry it corrects |

Every command takes a list of items and answers one shape, `Called`
([plural calls](../../../../_corpus/doc/architecture/record-changes.md#plural-calls)):
what applied, the items' values in the call's order; what was refused,
each item by its place with its reason and fix; and the one entry
that logged the call. Its label in `shared/models/commands.ts` declares
`atomic`, as the table says: entries posted together stand or fall
together, a month's accruals or a closing's, unless the caller asks
each alone, as an import of a journal does; payments of several leave
the bank all or none; corrections posted together correct together;
and a body's save is all or nothing, one body at a time. A call of
several is one entry, signed once; a call of one is the entry it
always was. Its entries stay gapless across a call: a refused item's
number rolls back with its savepoint, and the next item posts under
it.

- **post** posts a balanced entry that touches no cash account: it keeps
  the books and moves no money. An entry's balance is checked on the
  entry alone, so sums of entries commute and two posts settle in any
  order and never wait. The right to take money out of a
  share is `account.draw`'s, not this write's; it posts through
  `account-transaction`.
- **pay** pays a supplier with no bill behind it: one entry debiting
  the `supplier` role (`401`, fournisseurs, in France) and crediting the
  `bank` (`512`) by the amount paid;
  a recorded bill is paid by the bill's own write. It commutes as any entry
  does; what it takes from the bank is capped by the payer's mandate.
- **adjust** posts a correcting entry, naming the entry it corrects
  (`base: 'corrected'`): the notary refuses a second correction of the
  same entry. Whether a correction also needs the circle's motion is a
  circle setting, not part of the write's label.

## Public

The ops other slices guard on, run or react to, marked public in its
slice's `public`, each request fingerprinted in `apps/org/public.json`
so it only expands (`cella check public`): `transaction:transaction:adjust` and `transaction:transaction:post`.

## Powers

| Action | Power | Lanterne |
|---|---|---|
| post | `record-entry`, with no limit | Julien, as finance |
| pay | `pay-supplier`, within the mandate's limit for the amount paid | Julien, as finance, up to 3 000 € a payment |
| adjust | `record-entry`, with no limit; it may credit a cash account only to undo what it corrects | Julien, as finance |

`003-powers.sql` registers post's power in `cella.power`, and
`004-pay.sql` pay's, with `amount` as the payload field the limit caps,
and `006-adjust.sql` adjust's; the membership feat checks them.
Payroll is not this feat's: a month's pay posts through the `payslip`
feat's runs, by `payslip-transaction`.
Keeping the books is a duty, so a VAT return's clearing or an accrual
posts under `record-entry` whatever its size. A filed return's clearing
is an entry of its own, its lines on `vat-collected`, `vat-deductible`
and `vat-due` alone: it moves what `vat-collected` and `vat-deductible`
hold into `vat-due`, the VAT the return leaves owed to the state or owed
back by it, and touches no cash account; its payment or repayment moves
`vat-due` against the bank, so `vat-collected` and `vat-deductible`
carry only the VAT on supplies ([VAT return](#vat-return)). The journal
refuses by name an entry that moves `vat-collected` or `vat-deductible`
into `vat-due`, debiting `vat-collected` while it credits `vat-due` or
crediting `vat-deductible` while it debits `vat-due`, beside a line on
any other account, saying to post the clearing as an
entry of its own (`clears`, deferred as `balances` is, in
`server/drivers/pg/013-vat-return.sql`), so a credit note's VAT is
never posted with a clearing. A credit note moving its VAT the way a
clearing does, a customer's with a repayment of `vat-due` or a
supplier's with a payment of it, is refused too, and posts as two
entries.
An approval or a payment that posts its entry in another feat's write,
through a books graft (`bill-transaction`, `expense-transaction`,
`invoice-transaction`, `payslip-transaction`), asks `post-approved`
instead, the power to post on the assembly's behalf the entry a write
carries, over the circle of the record it posts: the assembly grants it
by a mandate it adopts, and no action of this feat asks it, so it posts
no free entry; it is in none of this feat's reading policies, so it
reads nothing. Lanterne's assembly grants it to whoever approves or pays
a bill, an expense, an invoice or a pay run, in the circles where they
do. Every member reads the books; reading
needs no power.

## Invariants

The transaction feat owns the guards about entries alone:

- every entry balances: its debits equal its credits;
- every amount is positive, in cents (`cella.amount`); a line is a debit
  or a credit, never both, never zero;
- an entry, once posted, never changes;
- an entry corrects only an entry of this journal.

What it does not own:

- that a line's account exists and its period is open, that a post
  touches no cash account and that a correction pays no cash out: the
  `account-transaction` graft's, since which accounts are cash is the
  chart's;
- that an invoice's issue, payments and void post the right entries: the
  `invoice-transaction` graft's;
- the writes that take money out of the bank besides `pay`: a member's
  draw (`account-membership-transaction`), an expense reimbursed
  (`expense-transaction`), a supplier's bill paid (`bill-transaction`)
  and a pay run paid (`payslip-transaction`), each
  posting through `record` under its own right and guard.

## What it does not know

Transaction knows no accounts beyond their codes, and no invoices,
members, distributions or periods. It does not know a period is closed; the
graft does. Statutory exports such as the FEC read the journal at rung
3; the UK's VAT return and its accounts read it now ([VAT
return](#vat-return), [accounts](#accounts)).

## VAT return

A VAT return is the journal's, read from the entries dated in its
period, never typed. The UK's is returned through HMRC's Making Tax
Digital API, version 1.0 of its VAT API
([priority markets](../../../../_corpus/doc/architecture/locales.md#priority-markets)).
`transaction.vat_return(start, finish)`
(`server/drivers/pg/013-vat-return.sql`) reads its nine boxes from the
lines its reader reads, through the journal's published queries, in the
base's minor units, beside the base itself. The jurisdiction data's
`vatReturn` says which codes its boxes of value sum: the UK's, in
`gb.ts`, sums income, the codes beginning `4`, into its sales, and
purchases and overheads, beginning `5` or `6`, into its purchases,
leaving out staff costs, `7`, and depreciation and finance costs, `8`
and `9`, which bear no VAT. A jurisdiction whose data holds no
`vatReturn`, France's and Spain's today, is refused by name, and so is
a period that ends before it starts.

A return leaves out a filed return's clearing, the lines of an entry
posting to `vat-collected`, `vat-deductible` or `vat-due` alone, and no
other line. The journal refuses a clearing posted beside any other line,
so every line of an entry that touches another account stands: a sale
or a purchase posted in the same entry as a payment still counts, and so
does a customer's credit note posted with a payment of `vat-due`, or a
supplier's with a repayment of it, in boxes 1 and 4 as in 6 and 7, while
the payment or repayment, `vat-due` against the bank, touches no box.
So boxes 1 and 4 read only the period's supplies, wherever a clearing is
dated: one dated inside the quarter it clears takes nothing from that
quarter's, and one dated in the next quarter takes nothing from the
next's; its boxes of value read every entry, which a clearing never
touches.

| Box | HMRC's name | What the journal gives |
|---|---|---|
| 1 | `vatDueSales` | the VAT charged: what `vat-collected` was credited less what it was debited |
| 2 | `vatDueAcquisitions` | nothing: the VAT due on goods brought into Northern Ireland from the EU |
| 3 | `totalVatDue` | boxes 1 and 2 |
| 4 | `vatReclaimedCurrPeriod` | the VAT reclaimed: what `vat-deductible` was debited less what it was credited |
| 5 | `netVatDue` | the difference of boxes 3 and 4, never below nothing, a repayment where box 4 is the larger |
| 6 | `totalValueSalesExVAT` | what the income codes were credited less what they were debited |
| 7 | `totalValuePurchasesExVAT` | what the purchase codes were debited less what they were credited |
| 8 | `totalValueGoodsSuppliedExVAT` | nothing: goods supplied from Northern Ireland to the EU |
| 9 | `totalAcquisitionsExVAT` | nothing: goods acquired into Northern Ireland from the EU |

Boxes 2, 8 and 9 hold only Northern Ireland's trade in goods with the
EU, whose VAT rules still reach it there; the rest of the UK sits outside
them, and the society the UK's data serves is Great Britain's ([legal
forms](../../../../_corpus/doc/forms.md#co-operative-society-great-britain)),
so they are nothing. Its codec, `shared/models/codecs/mtd.ts`, writes
the return as HMRC's body: boxes 1 to 5 in pounds and pence, 6 to 9 in
whole pounds, their pence dropped toward nothing as HMRC asks, each
written from its minor units as text, never through a float; a return
in any currency but GBP is refused.

Filing a return is I/O with HMRC, so it is a driver behind a port
([standards](../../../../_corpus/doc/architecture/locales.md#standards)): the
`Filing` port (`server/ports/`) asks HMRC for a VAT registration's
open obligations and submits a return for one, and its Making Tax
Digital driver, `server/drivers/mtd/`, implements it over HTTPS,
against HMRC's sandbox, `https://test-api.service.hmrc.gov.uk`, or its
live API, `https://api.service.hmrc.gov.uk`, whichever base its opener
names. It sends each request the bearer token of the OAuth grant HMRC
gave the user, and the fraud prevention headers HMRC requires of every
call, which its opener is handed as the connection gives them: it
refuses an opener without `Gov-Client-Connection-Method` and a header
outside HMRC's `Gov-` set. A refusal of HMRC's, such as
`DUPLICATE_SUBMISSION` or `TAX_PERIOD_NOT_ENDED`, comes back as its
status, code and message.

`file(db, { vrn, periodKey }, filing)`, bound in the api to the pg
driver, files one return: it asks HMRC for the registration's open
obligations, takes the period HMRC holds under the key, reads the
return for its dates from the journal as its caller reads it, and
submits it, finalised, answering the return and HMRC's receipt, its
processing date and form bundle number. A key HMRC holds no open
obligation under is refused before anything is sent. `vatReturn(db,
start, finish)` reads a return without filing it.

Filing is no command yet, so HMRC's receipt is not kept in the log:
who may file, by which power, and whether the log records a filing
before HMRC takes it or after, are not ruled, and a command not yet
built is not declared. Neither the shell nor the cli offers it; a
caller holding HMRC's grant files through the api.

## Accounts

A society's accounts are the journal's too, drawn from the entries up to
a period's last day, never typed: the profit and loss account over the
period and the balance sheet at its end. The UK's are exported as
inline XBRL (iXBRL), one XHTML document a person reads and a machine
reads the same figures from, tagged in the Financial Reporting
Council's taxonomy for FRS 102, its 2023 release. That is the form HMRC
takes accounts in beside a Corporation Tax return, which a society
makes, and the form Companies House takes a company's in. A society
registered under the 2014 Act files its accounts with the FCA, with its
annual return (s. 89), not with Companies House; nothing is filed from
here, and the export is the document the society sends.

`transaction.accounts(start, finish)`
(`server/drivers/pg/014-accounts.sql`) reads each code's movement over
the period and its balance at its end, debit positive, in the base's
minor units, from the lines its reader reads, through the journal's
published queries, as the VAT return does. The jurisdiction data's
`accounts` says which codes, by their first digits, make each figure;
the UK's, in `gb.ts`, the building lane's coinage on its nominal
ledger:

| Figure | Codes | Tagged as |
|---|---|---|
| Turnover | `4`, credits less debits over the period | `core:TurnoverRevenue` |
| Cost of sales | `5`, debits less credits | `core:CostSales` |
| Gross profit | turnover less cost of sales | `core:GrossProfitLoss` |
| Administrative expenses | `6`, `7` and `8` | `core:AdministrativeExpenses` |
| Operating profit | gross profit less administrative expenses | `core:OperatingProfitLoss` |
| Interest payable | `9` | `core:InterestPayableSimilarChargesFinanceCosts` |
| Profit for the period | operating profit less interest | `core:ProfitLoss` |
| Fixed assets | `10`, at the end | `core:FixedAssets` |
| Debtors | `11` | `core:Debtors` |
| Cash at bank and in hand | `12` | `core:CashBankOnHand` |
| Current assets | `11` to `19` | `core:CurrentAssets` |
| Creditors due within one year | `2`, credits less debits | `core:Creditors`, within one year |
| Net current assets | current assets less creditors | `core:NetCurrentAssetsLiabilities` |
| Total assets less current liabilities | fixed assets and net current assets | `core:TotalAssetsLessCurrentLiabilities` |
| Net assets | the same, since no code holds a creditor due after a year | `core:NetAssetsLiabilities` |
| Share capital | `30`, the members' withdrawable shares | `core:Equity`, share capital |
| Reserves | `31` | `core:Equity`, other reserves |
| Profit and loss account | `32`, and `4` to `9` not yet carried to it | `core:Equity`, retained earnings |
| Total equity | the three | `core:Equity` |

The figures are drawn and judged by `drawn`
(`shared/models/accounts.ts`), a pure function of the codes' rows: a
code no figure claims, as one beginning `33`, which the UK's ranges
leave out, is refused by name, and so is a balance sheet whose net assets are not its
equity, since one that does not balance is no accounts. Every account
of the period's income and costs not yet carried to the profit and loss
account by a closing entry is counted in it, so the balance sheet
balances before the year is closed, as the books' statements do. A
jurisdiction whose data holds no `accounts`, France's, Spain's and the
United States' today, is refused by name, and so is a period that ends
before it starts.

Its codec, `shared/models/codecs/ixbrl.ts`, writes the document: the
society's legal name from its particulars (`circle.particulars()`) as
`bus:EntityCurrentLegalOrRegisteredName`, the period's first and last
days and the balance sheet's, `bus:EntityDormantTruefalse` false, a
context for the period and one for its end, each equity figure and the
creditors in a context of its own naming the taxonomy's dimension
member, and one unit, the base's ISO 4217 code. Each figure is written
in pounds and pence from its minor units as text, never through a
float, its sign as iXBRL writes it, a negative figure shown in brackets
and tagged `sign="-"`. The document references the taxonomy's FRS 102
entry point, `https://xbrl.frc.org.uk/FRS-102/2023-01-01/FRS-102-2023-01-01.xsd`,
whose element names the codec was checked against on 27 Dec 2026; no
validator of HMRC's or Companies House's has run on it, and the notes,
the directors' or committee's report and the approval a full set of
accounts carries are not drawn.

`accounts(db, start, finish)`, bound in the api to the pg driver,
reads them as its caller reads the journal, and `ixbrl(db, start,
finish, entity)` writes their document, the entity identified as its
caller names it, by a scheme and an id, as the FCA's register number or
a Corporation Tax reference, since the society's particulars hold
neither. Neither the shell nor the cli offers
either yet.

## Schema

`transaction` (`server/drivers/pg/`):

- `transaction.entry`: id (`je-0041`, gapless, its number four digits or
  more, so `je-10000` follows `je-9999`, in every list too, which orders
  ids by their number, never as text), date, label,
  `corrects` and the receipt it was posted at; an entry carried over from
  before the log has no receipt.
- `transaction.line`: the entry, its line number, the account code, a
  side (`debit` or `credit`), one positive `cella.amount` and the
  `person` whose own figure it is, if anyone's.

A deferred constraint trigger checks that every entry balances over two
lines or more, and that each line holds an amount but in a fold, which
posts a person's line with none; the db library makes it immediate
before the verdict, so an unbalanced entry is refused inside the write.
It is a guard on the whole entry, so it reads every line, as the guards
role does: its function runs as its owner, as the trigger numbering
entries does, and sums all of the entry's lines whoever's transaction it
runs in, a write's or a dry run's (`cella.rehearse`), whatever accounts
they post to. It is never owned by `cella_guards`, which owns nothing,
so no guard running as that role can drop it or the triggers that
call it. A dry run, which reads as its reader, is judged so as the signed
write would be: an approve posting a line to an account its approver
cannot read balances in its dry run as it does when it is made. It says
only whether the entry balances: its refusal names the entry and its
number of lines, and the sums it read only in a write's transaction,
which reads the whole already, never in a dry run's.
Another trigger refuses any update or delete, but the notary's redaction
of a person's line: the journal is permanent. A third numbers each entry
(below). A fourth runs, before each line is inserted, whichever write
posts it, every check an extender registered by
`transaction.register_line_check(check, owner)`, the feat's published
register, each a function of the line, `(transaction.line) → void`,
that raises to refuse it, in the order of their owners and names, each
called by its schema-qualified name with the line cast to
`transaction.line`, so a check overloaded under its name runs the
overload registered and refuses no line it was not asked to; the
feat knows none of its extenders by name, and no extender puts a
trigger on the journal. All raise SQLSTATE `09000`.
A fifth runs, before each entry is inserted and after the third numbers
it, every check registered by `transaction.register_entry_check(check,
owner)`, each a function of the entry, `(transaction.entry) → void`,
called as the line checks are: what concerns the entry as a whole, as
its date does, is judged on its own row, never read back from the
journal, since a dry run reads as its reader, who may not read the
entry it posts.
`transaction.line_check` and `transaction.entry_check` are those
registers, registries the extenders' migrations fill through the
functions and never insert into.
The app role may select and insert; the guards role, `cella_guards`, may
select.

Every record names its owning circle, `circle`, a foreign key into
core's circles ([owning
circle](../../../../_corpus/doc/architecture/sql.md)): the root's, the
assembly's, unless the write that makes it names another.
`transaction.journal`, the counter, is a registry and names none. A journal
entry is the root's by design, and the writes that make one, a post, a
payment and an adjustment, name no circle: `transaction` registers
`transaction:transaction:post`, `transaction:transaction:pay` and
`transaction:transaction:adjust` the root's by design
(`circle.register_rootward`), so the guard of enabling lets them
whatever the root enables.

## Body

A journal entry keeps a body, its free-form discussion, a Loro snapshot of core body's blocks, saved by `transaction:body:save` (`server/drivers/pg/011-body.sql`), through its own update policy, `changes`, on the terms of `reads`. A save needs `discuss` in the record's circle and that the saver reads the record, by the terms of its row-level policy rather than the whole state a write's transaction sees (`transaction.legible`), and `based` refuses one that did not merge the body it replaces.

`transaction.permanent` leaves the body free: an update that changes no other column, keys included, passes once the record is fixed and when repeated, and one that changes another column beside it is refused as that column alone is.

`_tests/body.test.ts` saves a body after the record is fixed, again the same and by its fold, and is refused with another column beside it, and by one who does not read the record.

## Guards

- `transaction.corrects`, on `transaction:transaction:adjust`: the entry
  corrects the entry the payload names, and that entry's latest correction
  before it is the payload's `base`; a second correction from the same base
  is refused.
- `transaction.pays`, on `transaction:transaction:pay`: the entry is two
  lines, `401` debited and `512` credited, each by the payload's `amount`,
  so the mandate's limit caps what left the bank.

Each guard's conditions are transaction's rules, declared once as data
in `shared/models/rules.ts` ([guards from
rules](../../../../_corpus/doc/architecture/record-changes.md#guards-from-rules)): the
entry is there, a payment names its amount, and a correction corrects
the entry the payload names. That a payment's lines are exactly the two
reads several records, and that a correction's base is the latest is
concurrency: those rules are marked `sqlOnly`, their `WHEN`s SQL's
alone. Each guard says its rule's words, its reason and its fix with
the values it read, the entry the payload names and the one it
corrects, the amount, the codes of the suppliers' account and the bank,
and a correction's latest before it and the base read, and never a
person, so a refusal reads the same in the preview and from the
notary: `no entry <id>. Name the entry the write posted.`, `<id> is
not a payment of <amount> cents. Debit 401 and credit 512 by it,
nothing else.` and `<corrected> moved: its correction is <latest>, not
<base>. Read its latest correction and correct again.` among them. The
driver, `server/drivers/pg/rules.ts`, lists each guard transaction
registers, its two with the columns their rules read and its body's
three `sqlOnly`, and `_tests/conformance.test.ts` (`cella test
conformance transaction`) holds each guard's `WHEN`s equal to its rules
compiled and its `THEN`s to their words, and refusing and allowing as
`decide` does over generated states, by the same rule and in the same
words ([conformance](../../../../_corpus/doc/architecture/record-changes.md#conformance)).

## Folds

A post, a payment to a supplier and a correction fold by
`transaction.fold_post` (`server/drivers/pg/009-folds.sql`,
[folds](../../../../_corpus/doc/architecture/commands.md#folds)): the entry the payload names, posted
as the log keeps it. Every write that posts, this feat's or a graft's,
carries its entry in its payload as `logged` gives it, its date, its
label and its lines, as the journal shows them, but for a person's line,
whose amount it keeps as its commitment beside the person, so no entry
shows a person's figure in plain. `transaction.fold_record` posts it
again under its id, which the journal's trigger refuses unless it is the
next, with the receipt of the write its entry is in
(`transaction.receipt_of`): a person's line with no amount, its
commitment applied, since a folded scope opens none, and such lines
balance among themselves, each figure posted on both sides. A graft's
fold calls it as its handler calls `record`.

Its evolve (`shared/models/evolve.ts`) makes the journal from
its domain events as its folds do: each entry posted under the id its
payload names, with its date, label, currency, the coop's base where it
names none, and lines, a correction naming the entry it corrects, and
the counter moved on by one; a person's line with no amount, its figure
the commitment the log keeps, beside the others the fold applied; and
an erasure of a person's `books` data taking their commitments. An
entry a graft's write posts by `transaction.fold_record` it posts from
the posting that write's entry carries, which the caller reads for it
(`Posting`). It refuses what the fold and the journal's triggers refuse:
a posting with no label or lines, an id not the journal's next, a
currency other than the base, a correction of an entry not there, and
lines that do not balance over two or more. An entry's receipt, which
its fold reads from the log's row and no payload names, its body, which
a body's save folds apart, and its circle, the assembly's, it leaves
out. It replays a log from the entries, lines and counter its founding
carried, each event upcast from the version its entry was written at,
as the notary stamped it (`$v`), to the latest before evolve sees it
([domain events over
time](../../../../_corpus/doc/architecture/record-changes.md#domain-events-over-time)),
and every e2e scenario folded holds it equal to
`transaction.entry`, `transaction.line` and `transaction.journal`, row
for row, each commitment to a person's figure as the fold applied it
([replay equality](../../../../_corpus/doc/architecture/getting-there.md#replay-equality)).
`_tests/evolve.test.ts` (`cella test slice transaction`) folds a
fixture log by these folds and `transaction.fold_record`, a graft's
posting among it, and replays it by evolve, and finds the same journal;
`_tests/against.test.ts` holds that the comparison names an
entry the replay misses, one it holds alone, a changed column, a line's
among them, and the counter at another number.

## Handlers

- `record(tx, entry)`: posts an entry and its lines inside a write's
  transaction. Grafts that post, such as `invoice-transaction`, use it.
- `post` (confluent): records balanced entries. At rung 1 an entry is
  still refused when it does not balance or is dated in a closed
  period, so an item may be refused beside those that apply.
- `pay` (confluent): records supplier payments, each `401` against
  `512`, and commits its amount; refused beyond the payer's limit.
- `adjust` (ordered, `base: 'corrected'`): records correcting entries,
  each naming the entry it corrects and the base it read.

`post`, `pay`, `adjust` and `saveBody` each take a list, and the specs
`posting`, `paying`, `adjusting` and a body's `saving` are one item's
write each. A command maps each item to its spec and runs them as one
call (core db's `call`), the atomic its label declares, `post` the
caller's too: item by item, each in its own savepoint, so one item's
posting reads the journal the items before it posted, and each posts under
the next number.

Each posting loads, decides, evolves and appends
([handlers](../../../../_corpus/doc/architecture/code.md#handlers)), in
`record` (`server/handlers/record.ts`), which post, pay and
adjust share and a graft's posting calls through transaction's published
write. A correction loads the entry it corrects, with its lines, as its
reader, before the write's transaction (`loading`), so one its reader
cannot read is refused as one not there, in the same words, `no entry
<id>`; inside the transaction the posting reads the journal's counter,
the coop's base currency and the verdict date, which only the whole
gives. Decide reads the entry as the
domain event its write's entry in the log will be, posted under the
journal's next id, a person's figure as the commitment the notary
makes, and evolves the journal by it with transaction's evolve
(`shared/models/evolve.ts`), which refuses an entry that does
not balance; what the journal's triggers refuse, lines with no amount,
lines that do not balance and a currency other than the base, is
refused before evolve in the triggers' own words. Transaction's rules
judge what evolve leaves, a payment's and a correction's, a write they
refuse refused in the rule's words, its reason and its fix with the
values it read. The append
writes the entry evolve made, under its id, and its lines, a person's
line with the figure the command names, which the log keeps only as its
commitment, and takes the transaction's receipt without reading the
entry back, so a dry run, which reads as its reader, makes an entry its
reader may not read. An entry's version is the journal's counter as read: an
append over a journal another posting moved since is refused as a
serialization failure, and `write` runs the whole write again on the
moved journal. Only transaction writes journal lines. A body's save
(`server/handlers/body.ts`) stays the body's: it loads the entry as
its saver, refused in the same words where they cannot read it, then
locks the entry's body and saves it.

The handlers, `codes` and a body's save among them, reach the database
only through one port, `Entries` (`server/ports/`, [ports and
drivers](../../../../_corpus/doc/architecture/package.md#ports-and-drivers-laid-out)),
opened on the reader's connection for a load and on the write's
transaction for the rest, and `codes`' on whatever connection its caller
hands it: to load an entry, read the journal's head, append an entry
evolve made,
read the codes roles stand for, lock an entry's body and save it, and
read a VAT return, on its caller's connection.
Its pg driver, `server/drivers/pg/entries.ts`, holds their SQL;
the api binds the handlers to it (`server/api/writes.ts`), so
the shell, a graft that posts through `record(tx, entry)` and `codes(tx,
roles)`, and every write a test calls take no port. `file` is handed a
second port, `Filing`, opened by its caller on HMRC's grant, since
which driver reaches HMRC, and with whose token, is the caller's
([VAT return](#vat-return)). The collection's
body save is `plural` (`@cella/org-db`): a form's post calls it with
one item and answers its write's outcome, and a post of `items` calls
it once with them all.

Its query by id, `entry(db, ids)`, takes the ids it reads and returns
their entries, each with its lines and the entries that correct it, in
the order asked, one the reader cannot read or that is not there left
out, in three queries whatever the number of ids; `journal(db)` returns
every one.

Entry ids are gapless, as the FEC export at rung 3 requires a continuous
journal. A trigger numbers each entry from `transaction.journal`, a counter
row the write locks until it commits, as `submit` locks the log's head; a
refused write rolls the counter back with everything else, so it leaves no
gap. An entry that names its own id, as every posting names the one
evolve gave it and the seed's carried-over entries name theirs, must name
the next number; one that does not was decided on a journal another
posting has moved since, and is refused as a serialization failure.

## Tests

`_tests/journal.test.ts`, the feat's slice test (`cella test
slice transaction`), runs on the app's core and this feat alone: an entry
balances or is refused, ids are gapless and a refused entry returns its
number, nothing posted changes, `transaction.pays` takes a payment and
nothing else, `transaction.corrects` refuses a second correction from the same base,
the journal numbers on past four digits, `je-10000` after `je-9999`,
and lists `je-10000` before `je-9999`, the latest first; an entry
posting a line to an account its poster cannot read balances in a dry
run as in the write, and its refusal in a dry run names no sum; and a person's
line is logged as its commitment, folds with no amount, and is refused
with none outside a fold. Its handlers post what evolve leaves: an entry
posted through `record` is the one evolve made, under the id it gave,
its lines as written; a correction of an entry not there is refused at
its load; and an append over a journal another posting moved since its
load is refused as a serialization failure, rolling back with it, which
`write` runs again. Its commands are plural: a call of several
postings is one entry, signed once, applying each its rules let stand
under gapless numbers where the caller asks each alone, and none where
it is atomic, its refusals by place with their reasons and fixes; a
call where nothing applied is no entry; and `entry(db, ids)` returns
the entries asked, in their order, one not there left out.

`_tests/mtd.test.ts` holds the VAT return and its driver: under the
UK's data a period with no entries returns nothing in every box, and
under France's, which holds no `vatReturn`, the return is refused by
name, as is a period ending before it starts; the codec writes boxes 1
to 5 in pounds and pence and 6 to 9 in whole pounds, a negative box
among them, and refuses a currency but GBP; the driver, against a
server standing in for HMRC on the loopback, asks for open obligations
and posts a return to HMRC's paths with its media type, bearer token
and fraud prevention headers, refuses an opener without the connection
method or with a header outside HMRC's, and answers HMRC's refusal by
its code; and `file` takes the period of HMRC's obligation, refusing a
key HMRC holds none under before it sends anything. The same file
files against HMRC's sandbox where the environment holds a sandbox
grant, `HMRC_SANDBOX_TOKEN` and `HMRC_SANDBOX_VRN`, and skips that test
where it holds none. Kiln's scenario files its first quarter
([Kiln](../../fixtures/kiln/index.md#its-scenario)).

`_tests/ixbrl.test.ts` holds the accounts: under the UK's data a period
with no entries draws nothing in every figure, in the base, and under
France's, which holds no `accounts`, they are refused by name, as is a
period ending before it starts; `drawn` gathers each code into its
figure, counts the period's income and costs not yet carried into the
profit and loss account, and refuses a code no figure claims and a
balance sheet that does not balance; and the codec writes a
well-formed XHTML document naming the taxonomy's entry point, the
society's name, its two contexts and the dimensioned ones, each figure
once in pounds and pence under its element, a negative one in brackets
with `sign="-"`, and a name that is markup escaped.

## Reads

Every entry and line reads for whoever holds `record-entry`, `carry-books` or `close-period` (`server/drivers/pg/007-reads.sql`, [the pattern](../../../../_corpus/doc/architecture/sql.md)). A graft that knows whose an account is opens its lines further: `account-transaction` opens the coop's own accounts' lines to every member and a capital account's to its holder. The policy asks the accounts the reader reaches once per query, as a set (`account = ANY ((SELECT cella.reached('transaction'))::text[])`), never row by row, so listing the journal costs the same whoever reads it: measured on Lanterne's 47 entries and 142 lines on 20 Nov 2026, a member counts every line they read in about 30 ms, where asking each line's account one by one took 1.2 to 7 s. An entry reads wherever one of its lines does, which Postgres answers by one hashed read of the lines the reader reads, not one per entry; and its amount, `transaction.amount`, counts every line, read or not. Alone, without that graft, only the books' keepers read the journal. A write's transaction reads it whole, as the guards do.

Its one form, a body's save, declares core body's `saved` beside its
reader, in `server/api/body.ts`: its `snapshot`, `base` and each
`contributor`; and a command's flags, and its body in the description,
are those fields ([rest](../../../../_corpus/doc/architecture/shells.md#rest)).
So `cella transaction save --help` lists them, and a flag or a field
none declares is refused before anything is signed.

## Shell

The journal, as the `transactions` collection, the latest entry first,
by its number, so `je-10000` lists before `je-9999`, each with the sum of
its debits; an entry's page, its header's crumb its id, is titled by its
label, links the entries that correct it, in their numbers' order, and
opens on its lines, a panel, then its Notes, its body (`panels`, [record
page layout](../../../../_corpus/doc/architecture/the-shell.md#record-page-layout)),
with no tab. `/journal` and its entries' old addresses
redirect there. Posting
from the shell is not offered: the pilot's entries come from invoices,
bills and expenses, through their grafts.

## Lanterne

- Forty entries from 1 July to 24 October 2026, `je-0001` to `je-0040`.
- `je-0001` carries the opening balances over from the previous tool: the
  bank at 92 000 €, each member's capital, the reserves and the 2025
  result, 61 400 €, not yet distributed, against it.
- Each invoice posts an entry on issue (`411` against `706` and `44571`)
  and one per payment (`512` against `411`). `je-0026` is the credit note
  that voided F-2026-0050.
- July to September's pay runs were carried over as one entry a month,
  `je-0009`, `je-0019` and `je-0031` (`641` and `645` against `512`),
  which `payslip-transaction` links to their runs; October's run posts
  through the payslip feat.

## Code

Transaction is laid out ([where code lives](../../../../_corpus/doc/architecture/code.md)):
its folders are its layers. Its package sits at its own folder, its
`package.json` beside this doc and its `feat.toml`, its code in
`client/`, `server/` and `shared/`, each file in its layer, its
`_tests/` beside them, and no `core/` and no `src/`.

| Folder | Layer | Holds |
|---|---|---|
| `shared/models/` | models | the entry, its lines, a payment and a correction, its domain events and their evolve, its actions, its body's save, the account roles and the jurisdiction data's shape with France's codes, Spain's, the United States', the UK's and Canada's, the codes the UK's VAT return sums, its rules, a VAT return's boxes with their codec to HMRC's body, `codecs/mtd.ts`, and the accounts drawn from the codes, `accounts.ts`, with their codec to iXBRL, `codecs/ixbrl.ts`; `./models` |
| `server/ports/` | interfaces | `Entries`, what its handlers need of storage, and `Filing`, what filing a VAT return needs of HMRC |
| `server/handlers/` | handlers | `record`, `codes`, `post`, `pay`, `adjust`, a body's save, `file` and `accounts`, each handed its ports |
| `server/drivers/pg/` | drivers | all of its SQL, its migrations and its analytical contract; the `Entries` port over `transaction.*`, its reads of the journal, of an entry's body, of a VAT return and of the accounts, its rules compiled to its guards' SQL, and its folded journal compared for replay equality |
| `server/drivers/mtd/` | drivers | the `Filing` port over HMRC's Making Tax Digital VAT API |
| `server/api/` | api | its slice, its writes bound to the pg driver, its body's save and mount, a VAT return's read and its filing, the Making Tax Digital driver's opener, the accounts' read and their iXBRL, its published queries, and its analytical contract; `./api` |
| `client/components/` | components | `Lines`, an entry's lines |
| `client/api/` | bindings | the handle of its `transactions` collection, in `collections.ts`, by which other slices extend or list it and its views mount it; `./bindings` |
| `client/api/views/` | app | its views by core's specs, the `transactions` collection and its page, which the shell mounts by spec; `./app` |

## Queries

The journal's published queries ([queries in SQL](../../../../_corpus/doc/architecture/package.md#queries-in-sql)), `server/drivers/pg/012-queries.sql`, read each entry and each line as their reader reads them, under their row-level policies: `transaction.entries`, each entry, its date and its label, and `transaction.lines`, each line, its account, side and amount; and `transaction.taxes`, the return, each levy's tax collected, deductible and owed by month ([taxes](#taxes)). A graft joining the journal reads it only through them, never its tables ([permission propagation](../../../../_corpus/doc/architecture/grafts.md#permission-propagation)). Its guard queries, `transaction.journal_entries` and `transaction.journal_lines`, read every entry and every line as their owner, for a guard that judges the books past what any actor reads, as a correction's cash or the legal reserve, and only `cella_guards` reads them. The queries are declared among its calls, in `server/api/queries.ts`, and the web shell serves each as any query.

A graft calls `transaction.amount` too, an entry's amount, what its debits add up to, whole for whoever calls it: a function that runs as its owner and declares what it shares, `'audience: shared by entry: …'`, which the app alone may call ([queries in SQL](../../../../_corpus/doc/architecture/package.md#queries-in-sql)).

## Analytics

Its [analytical contract](../../../../_corpus/doc/architecture/sql.md#analytical-contracts), `server/drivers/pg/analytics.sql`, publishes `transaction.months` to the analytics shell: the transaction feat's analytical contract. A line on a member's capital account is theirs, and only the account-transaction graft knows which accounts are held, so the journal shows here only as sums: `transaction.months`, shared by `month`, each month's entries and what they moved, and `transaction.postings`, shared by `entry`, `day` and `account`, what each entry posted to each account on its day, which the grafts that know whose an account is sum into their own contracts, as account-transaction's `movements` sums it by day with a member's capital account in its parent's code ([analytical contracts](../../../../_corpus/doc/architecture/sql.md#analytical-contracts)). `transaction.postings` is counted by every line: its contributions, `transaction.postings_contributions`, are each line of each of its cells by the person it names, or by no one where it names none, read by transaction's powers. A line on a member's capital account is theirs whether or not its writer named them, and only a graft knows which accounts are held, so a cell reads only to a reader whose powers over the journal cover its lines' circles, as the journal's own row-level policies open it, to the member whose own lines it all is, or where open books shares it ([what is withheld](../../core/feats/analytics/index.md#what-is-withheld)); `_e2e/analytics-shell.test.ts` holds that a line on a member's capital account naming no one is withheld from a reader outside the books and read by finance's holder. Its views are declared published queries, in `server/api/contract.ts`, which the web shell serves through the port as the analytics shell reads them, but the contributions, which only the port reads.
