CREATE SCHEMA expense_project;

-- The project an expense was spent for, to be billed on to its client.
-- Both sides are referenced by id, with no foreign key into either feat;
-- an expense under no project is the coop's own.
-- A link, no record of its own: it keeps no circle and reads where
-- its expense and its project both read, by core's policy ends.
CREATE TABLE expense_project.rebill (
  expense text PRIMARY KEY,
  project text NOT NULL
);
COMMENT ON TABLE expense_project.rebill IS 'link: expense = expense.expense.id, project = project.project.id';

CREATE INDEX ON expense_project.rebill (project);

-- Its guard's WHENs are expense-project's rules, shared/models/rules.ts,
-- compiled by its driver; _tests/conformance.test.ts holds them
-- equal.

-- expense-project:expense:rebill — the member files their own expense
-- under a live project, while it is not yet reimbursed or refused.
CREATE FUNCTION expense_project.files(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN e.id IS NULL THEN 'no expense ' || coalesce(x.expense, 'is named')
    WHEN e.member IS DISTINCT FROM cella.actor() THEN 'the actor may not file ' || e.id || ': it is another member''s expense'
    WHEN e.status IN ('refused', 'reimbursed') THEN e.id || ' is ' || e.status
    WHEN p.id IS NULL THEN 'no project ' || coalesce(x.project, 'is named')
    WHEN p.archived IS NOT NULL THEN p.id || ' was archived on ' || p.archived::text
  END
  FROM (SELECT payload ->> 'expense' AS expense, payload ->> 'project' AS project) x
  LEFT JOIN expense.claims e ON e.id = x.expense
  LEFT JOIN project.portfolio p ON p.id = x.project;
END;

INSERT INTO cella.guard (op, fn, owner) VALUES ('expense-project:expense:rebill', 'expense_project.files(jsonb)', 'expense-project');

-- Filing one's expense on a project is every employee's right, as
-- claiming it is; expense_project.files checks it is their own.
INSERT INTO cella.power (op, power, amount, owner) VALUES
  ('expense-project:expense:rebill', 'claim-expense', NULL, 'expense-project');

-- What each project's members spent for it, to bill on, by status, per
-- currency: never one sum of unlike currencies. It reads expense's table as
-- its owner, never `expense.claims`: Postgres reads a reader's query
-- nested in an owner's view as the view's reader, and these sums are
-- every reader's (tools/joined.mjs).
CREATE VIEW expense_project.spent AS
SELECT r.project, e.currency, count(*)::integer AS expenses,
       coalesce(sum(expense.total(e)) FILTER (WHERE e.status IN ('approved', 'reimbursed')), 0) AS approved,
       coalesce(sum(expense.total(e)) FILTER (WHERE e.status IN ('draft', 'submitted')), 0) AS pending
FROM expense_project.rebill r
JOIN expense.expense e ON e.id = r.expense
GROUP BY r.project, e.currency;
COMMENT ON VIEW expense_project.spent IS 'audience: shared by project, currency: what each project spent per currency, summed over every expense filed on it in that currency';

GRANT USAGE ON SCHEMA expense_project TO cella_app, cella_guards;
GRANT SELECT ON expense_project.rebill, expense_project.spent TO cella_app, cella_guards;
GRANT INSERT, UPDATE ON expense_project.rebill TO cella_app;
