-- The expense-project graft's analytical contract: which project each
-- expense is rebilled to, and each end's circle, the expense's and the
-- project's.
CREATE VIEW expense_project.rebills AS
SELECT r.expense, r.project, e.circle, p.circle AS project_circle
FROM expense_project.rebill r
JOIN expense.expenses e ON e.id = r.expense
JOIN project.projects p ON p.id = r.project;
COMMENT ON VIEW expense_project.rebills IS 'audience: scoped by circle';

-- Each project's expenses in the base's minor units: approved and
-- reimbursed, and still pending. The reports are in the base until
-- foreign exchange is built, so it sums the expenses in the base alone,
-- never unlike currencies; `spent` holds each currency's.
CREATE VIEW expense_project.totals AS
SELECT r.project, count(*)::integer AS expenses,
       coalesce(sum(e.net + coalesce(e.vat, 0)) FILTER (WHERE e.status IN ('approved', 'reimbursed')), 0)::bigint AS approved,
       coalesce(sum(e.net + coalesce(e.vat, 0)) FILTER (WHERE e.status IN ('draft', 'submitted')), 0)::bigint AS pending
FROM expense_project.rebill r
JOIN expense.expenses e ON e.id = r.expense
WHERE e.currency = cella.base()
GROUP BY r.project;
COMMENT ON VIEW expense_project.totals IS 'audience: shared by project';

-- What each person filed on each project, approved and pending each
-- apart, which the port reads to withhold a project too few people or one
-- or two of them spent for on either, and no report reads.
CREATE VIEW expense_project.totals_contributions AS
SELECT r.project, e.member AS person, e.circle,
       coalesce(sum(e.net + coalesce(e.vat, 0)) FILTER (WHERE e.status IN ('approved', 'reimbursed')), 0)::bigint AS approved,
       coalesce(sum(e.net + coalesce(e.vat, 0)) FILTER (WHERE e.status IN ('draft', 'submitted')), 0)::bigint AS pending
FROM expense_project.rebill r
JOIN expense.expenses e ON e.id = r.expense
WHERE e.currency = cella.base()
GROUP BY r.project, e.member, e.circle;
COMMENT ON VIEW expense_project.totals_contributions IS 'audience: contributions to expense_project.totals, read by expense; floor 5 contributors, largest 50%, two 80%';
COMMENT ON COLUMN expense_project.totals_contributions.person IS 'personal: who filed it, which only the port reads';

-- What each project's members spent for it, to bill on, approved and
-- reimbursed or still pending, per currency, never one sum of unlike
-- currencies, which a project's page reads through the port as its
-- reader: every project, one with no expense filed on it a row of no
-- currency and no figure, which is no one's and reads, so a project the
-- page finds no row of is withheld. It reads expense's contract,
-- `expense.expenses`, never its table.
CREATE VIEW expense_project.spent AS
SELECT p.id AS project, e.currency, count(e.id)::integer AS expenses,
       coalesce(sum(e.net + coalesce(e.vat, 0)) FILTER (WHERE e.status IN ('approved', 'reimbursed')), 0)::bigint AS approved,
       coalesce(sum(e.net + coalesce(e.vat, 0)) FILTER (WHERE e.status IN ('draft', 'submitted')), 0)::bigint AS pending
FROM project.projects p
LEFT JOIN (expense_project.rebill r JOIN expense.expenses e ON e.id = r.expense) ON r.project = p.id
GROUP BY p.id, e.currency;
COMMENT ON VIEW expense_project.spent IS 'audience: shared by project, currency';

-- What each person filed on each project in each currency, approved and
-- pending each apart, which the port reads to withhold a project's
-- spending from a reader who could not read every expense in it, where
-- too few people or one of them spent most of it, and no report reads.
CREATE VIEW expense_project.spent_contributions AS
SELECT r.project, e.currency, e.member AS person, e.circle,
       coalesce(sum(e.net + coalesce(e.vat, 0)) FILTER (WHERE e.status IN ('approved', 'reimbursed')), 0)::bigint AS approved,
       coalesce(sum(e.net + coalesce(e.vat, 0)) FILTER (WHERE e.status IN ('draft', 'submitted')), 0)::bigint AS pending
FROM expense_project.rebill r
JOIN expense.expenses e ON e.id = r.expense
GROUP BY r.project, e.currency, e.member, e.circle;
COMMENT ON VIEW expense_project.spent_contributions IS 'audience: contributions to expense_project.spent, read by expense; floor 5 contributors, largest 50%, two 80%';
COMMENT ON COLUMN expense_project.spent_contributions.person IS 'personal: who filed it, which only the port reads';

-- Amounts held to the coop's base until foreign exchange is built, which
-- a report may sum with no currency beside them.
COMMENT ON COLUMN expense_project.totals.approved IS 'money: base';
COMMENT ON COLUMN expense_project.totals.pending IS 'money: base';
COMMENT ON COLUMN expense_project.spent.approved IS 'money: currency';
COMMENT ON COLUMN expense_project.spent.pending IS 'money: currency';
