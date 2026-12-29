+++
title = "Feat flags"
updated = 2026-12-28
+++

# Feat flags

A feat's `feat.toml` names it, its category, the feats it requires, its
group, the sidebar section it opens in (home, governance, office, work,
payments, ledger, equity, or platform, which is Settings' own sidebar),
whether it is built in, the rung it arrives at, the grafts it
declares and its change flags ([flags](flags.md)).

Its **category** (`category`) is the label a coop finds it under, by who
in the coop uses it: governance, business, operations, people, finance
or office. Its **requirements** (`requires`) are the feats it must be
installed with, as bill, expense, invoice, payslip and returns require
account and transaction: no invoicing without the books. Categories and
requirements help a coop find and install feats; they are no
architecture. A requirement is never an import, and is checked at
install: an install naming a feat whose requirement the coop has not
installed, and does not name with it, is refused
([installing](../../../apps/org/core/feats/circle/index.md#installing)).
`cella check feats` refuses a feat without a category
or with one not of those six, a requirement
that names no other feat of the app, and a feat's package depending on
a feat it requires, as on any other feat. Groups are for navigation only; they are a field, not
directories. A coop enables the feats it uses; a disabled feat's pages are
not served and its jobs and subscriptions go inert. Built-in feats are
always on.
