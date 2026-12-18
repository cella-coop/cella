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

-- Amounts held to the coop's base until foreign exchange is built, which
-- a report may sum with no currency beside them.
COMMENT ON COLUMN expense_project.totals.approved IS 'money: base';
COMMENT ON COLUMN expense_project.totals.pending IS 'money: base';
