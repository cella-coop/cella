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
-- attaches nothing: that is each rule's other way to hold, and its ELSE's.
-- Its WHENs are expense-file's rules, shared/models/rules.ts, compiled by
-- its driver, but its ELSE, the file feat's check, which it marks
-- sqlOnly; _tests/conformance.test.ts holds them equal. It reads the
-- expense through the expense feat's published `expense.claims`.
CREATE FUNCTION expense_file.attaches(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN (x.file IS NOT NULL OR cella.action() IS DISTINCT FROM 'expense:expense:capture') AND e.id IS NULL
      THEN 'no expense ' || coalesce(x.expense, 'is named')
    WHEN (x.file IS NOT NULL OR cella.action() IS DISTINCT FROM 'expense:expense:capture') AND e.member IS DISTINCT FROM cella.actor()
      THEN 'the actor may not attach a receipt to ' || e.id || ': it is another member''s expense'
    WHEN (x.file IS NOT NULL OR cella.action() IS DISTINCT FROM 'expense:expense:capture') AND e.status IN ('refused', 'reimbursed')
      THEN e.id || ' is ' || e.status
    WHEN (x.file IS NOT NULL OR cella.action() IS DISTINCT FROM 'expense:expense:capture') AND r.file IS NULL
      THEN coalesce(x.file, 'no file') || ' is not attached to ' || e.id
    ELSE CASE WHEN x.file IS NOT NULL OR cella.action() IS DISTINCT FROM 'expense:expense:capture'
      THEN file.stored(x.file, 'expense-receipt', e.member) END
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

GRANT USAGE ON SCHEMA expense_file TO cella_app, cella_guards;
GRANT SELECT ON expense_file.receipt TO cella_app, cella_guards;
GRANT INSERT ON expense_file.receipt TO cella_app;
