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
-- compiled by its driver, and each THEN its rule's words;
-- _tests/conformance.test.ts holds them equal.

-- expense-project:expense:rebill — the member files their own expense
-- under a live project, while it is not yet reimbursed or refused.
CREATE FUNCTION expense_project.files(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN e.id IS NULL THEN 'no expense ' || coalesce(x.expense::text, 'none') || '. Name an expense the coop holds.'
    WHEN e.member IS DISTINCT FROM cella.actor()
      THEN coalesce(e.id::text, 'none') || ' is another member''s expense, and a member files only their own. File an expense of your own.'
    WHEN e.status IN ('refused', 'reimbursed') THEN coalesce(e.id::text, 'none') || ' is ' || coalesce(e.status::text, 'none') || '. File an expense still open.'
    WHEN p.id IS NULL THEN 'no project ' || coalesce(x.project::text, 'none') || '. Name a project the coop holds.'
    WHEN p.archived IS NOT NULL
      THEN coalesce(p.id::text, 'none') || ' was archived on ' || coalesce(p.archived::text, 'none') || '. File it under a live project.'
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

-- A filing binds its project too, so it needs charge-project over the
-- project's circle as well: the project's owning circle, read from the
-- project by the id the payload's `project` names, null where there is
-- none, its kind `projects`, so a project member's mandate scoped held
-- covers the project they hold the role for. circle-person's guard
-- judges the expense's circle first, then this one.
CREATE FUNCTION expense_project.bound(project text) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT p.circle FROM project.portfolio p WHERE p.id = bound.project;
END;

SELECT circle_person.register_binding('expense-project:expense:rebill', 'project', 'expense_project.bound(text)', 'charge-project', 'expense-project', 'projects');

-- What each project's members spent for it is its analytical contract's,
-- `expense_project.spent`, read through the port (analytics.sql).

GRANT USAGE ON SCHEMA expense_project TO cella_app, cella_guards;
GRANT SELECT ON expense_project.rebill TO cella_app, cella_guards;
GRANT INSERT, UPDATE ON expense_project.rebill TO cella_app;

-- Its record's own feat is an end too (architecture/grafts.md, "Permission
-- propagation"): the expense's circle, read from the expense by the id the payload's `expense`
-- names through expense's published query, `expense.claims`, never its table, null
-- where there is none, so circle-person's guard judges claim-expense over the
-- circle the expense is in, and not only over the one the payload names.
CREATE FUNCTION expense_project.owning(id text) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT r.circle FROM expense.claims r WHERE r.id = owning.id;
END;

SELECT circle_person.register_binding('expense-project:expense:rebill', 'expense', 'expense_project.owning(text)', 'claim-expense', 'expense-project');
