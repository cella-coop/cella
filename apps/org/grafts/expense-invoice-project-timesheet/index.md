+++
title = "expense-invoice-project-timesheet"
updated = 2026-12-17
+++

Retired. A project's margin, its budget burn, its forecasts and its watch
are a report of the `report` feat
([the project margins](../../feats/report/index.md#the-project-margins)),
joined in the analytics shell from what `invoice-project`,
`project-timesheet` and `expense-project` publish, so no graft joins the
four feats any more. It has no code and no writes; `project` still
declares it so its migrations stay.

## Schema

Its migrations stay until launch squashes the tree's: `server/drivers/pg/001` made
`expense_invoice_project_timesheet`, its thresholds and its `margin(day)`,
and `server/drivers/pg/002` drops all three; its `margin(day)` read project only through its published query, `project.portfolio`, never its table ([permission propagation](../../../../_corpus/doc/architecture.md#permission-propagation)). The thresholds are the `report` feat's.

It keeps no link table ([link
tables](../../../../_corpus/doc/architecture.md#link-tables)): the
threshold `server/drivers/pg/001` makes is a record of its own, a
project's watch, commented `'record: …'`, and names its owning circle,
`circle`, a foreign key into core's circles ([owning
circle](../../../../_corpus/doc/architecture.md#sql)), until
`server/drivers/pg/002` drops it.
