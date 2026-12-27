CREATE SCHEMA expense_file;

-- The receipts attached to an expense, each a file of class
-- expense-receipt about the expense's member, attached once. Both by id,
-- with no foreign key into either feat.
-- A link, no record of its own: it keeps no circle and reads where
-- its expense and its file both read, by core's policy ends.
CREATE TABLE expense_file.receipt (
  expense text NOT NULL,
  file text NOT NULL UNIQUE,
  PRIMARY KEY (expense, file)
);
COMMENT ON TABLE expense_file.receipt IS 'link: expense = expense.expense.id, file = file.file.id';

-- expense-file:expense:attach, and a capture that carries its receipt:
-- the receipt is a file the actor uploaded by this write, about
-- themselves and of class expense-receipt, attached to their own expense
-- while it is neither refused nor reimbursed. A capture without one
-- attaches nothing: that is each rule's other way to hold.
-- Its WHENs are expense-file's rules, shared/models/rules.ts, compiled by
-- its driver, but its last, the file feat's check, which it marks
-- sqlOnly, and each THEN its rule's words; _tests/conformance.test.ts
-- holds them equal. It reads the expense through the expense feat's
-- published `expense.claims`.
CREATE FUNCTION expense_file.attaches(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN (x.file IS NOT NULL OR cella.action() IS DISTINCT FROM 'expense:expense:capture') AND e.id IS NULL
      THEN 'no expense ' || coalesce(x.expense::text, 'none') || '. Name an expense the coop holds.'
    WHEN (x.file IS NOT NULL OR cella.action() IS DISTINCT FROM 'expense:expense:capture') AND e.member IS DISTINCT FROM cella.actor()
      THEN coalesce(e.id::text, 'none') || ' is another member''s expense, and a receipt is attached only to one''s own. Attach it to an expense of your own.'
    WHEN (x.file IS NOT NULL OR cella.action() IS DISTINCT FROM 'expense:expense:capture') AND e.status IN ('refused', 'reimbursed')
      THEN coalesce(e.id::text, 'none') || ' is ' || coalesce(e.status::text, 'none') || '. Attach it to an expense still open.'
    WHEN (x.file IS NOT NULL OR cella.action() IS DISTINCT FROM 'expense:expense:capture') AND r.file IS NULL
      THEN coalesce(x.file::text, 'none') || ' is not attached to ' || coalesce(e.id::text, 'none') || '. Attach it with this write.'
    WHEN (x.file IS NOT NULL OR cella.action() IS DISTINCT FROM 'expense:expense:capture') AND file.stored(x.file, 'expense-receipt', e.member) IS NOT NULL
      THEN 'the file is not the member''s receipt: ' || coalesce(file.stored(x.file, 'expense-receipt', e.member)::text, 'none') || '. Upload the receipt with this write, about yourself.'
  END
  FROM (SELECT payload ->> 'expense' AS expense, payload ->> 'file' AS file) x
  LEFT JOIN expense.claims e ON e.id = x.expense
  LEFT JOIN expense_file.receipt r ON r.expense = x.expense AND r.file = x.file;
END;

INSERT INTO cella.guard (op, fn, owner) VALUES
  ('expense-file:expense:attach', 'expense_file.attaches(jsonb)', 'expense-file'),
  ('expense:expense:capture', 'expense_file.attaches(jsonb)', 'expense-file');

-- Attaching a receipt to one's claim is every employee's right, as
-- claiming it is; expense_file.attaches checks the claim is their own.
INSERT INTO cella.power (op, power, amount, owner) VALUES
  ('expense-file:expense:attach', 'claim-expense', NULL, 'expense-file');

-- Attaching binds the receipt it stores too, and so does a capture
-- carrying one, so each needs upload-file, the power the file feat names
-- over its files and every person's right, over the file's circle as
-- well: its owning circle, read through file's published query,
-- `file.kept`, by the id the payload's `file` names, null where there is
-- none, as a capture without a receipt names none. circle-person's guard
-- judges the expense's circle first, then this one.
CREATE FUNCTION expense_file.bound(file text) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT f.circle FROM file.kept f WHERE f.id = bound.file;
END;

SELECT circle_person.register_binding('expense-file:expense:attach', 'file', 'expense_file.bound(text)', 'upload-file', 'expense-file', 'files');
SELECT circle_person.register_binding('expense:expense:capture', 'file', 'expense_file.bound(text)', 'upload-file', 'expense-file', 'files');

GRANT USAGE ON SCHEMA expense_file TO cella_app, cella_guards;
GRANT SELECT ON expense_file.receipt TO cella_app, cella_guards;
GRANT INSERT ON expense_file.receipt TO cella_app;

-- Its record's own feat is an end too (architecture/grafts.md, "Permission
-- propagation"): the expense's circle, read from the expense by the id the payload's `expense`
-- names through expense's published query, `expense.claims`, never its table, null
-- where there is none, so circle-person's guard judges claim-expense over the
-- circle the expense is in, and not only over the one the payload names.
CREATE FUNCTION expense_file.owning(id text) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT r.circle FROM expense.claims r WHERE r.id = owning.id;
END;

SELECT circle_person.register_binding('expense-file:expense:attach', 'expense', 'expense_file.owning(text)', 'claim-expense', 'expense-file');
