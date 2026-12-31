CREATE SCHEMA expense_transaction;

-- Which entry each expense event posted: its approval, which charges it,
-- and its reimbursement, which pays it. Both sides are referenced by id,
-- with no foreign key into either feat.
-- A link, no record of its own: it keeps no circle and reads where
-- its entry and its expense both read, by core's policy ends.
CREATE TABLE expense_transaction.posting (
  entry text PRIMARY KEY,
  expense text NOT NULL,
  event text NOT NULL CHECK (event IN ('charge', 'payment')),
  UNIQUE (expense, event)
);
COMMENT ON TABLE expense_transaction.posting IS 'link: entry = transaction.entry.id, expense = expense.expense.id';

-- The lines an expense's event posts, each role to its code in the
-- jurisdiction's chart (`transaction.code`): its approval charges its
-- category by the amount before VAT, and each levy's deductible account
-- by its tax (`transaction.levy_code`), the deductible VAT
-- (`vat-deductible`, 44566 in France) by the VAT and each levy the
-- jurisdiction stacks on it, Quebec's QST beside the GST, its own, but a
-- levy no credit recovers, whose tax is charged to the category with the
-- net, as British Columbia's PST is; owed to the member (`staff`, 421) in
-- all; its reimbursement settles what is owed them from the bank (`bank`,
-- 512). The VAT posts wherever the expense names it, as before levies
-- were held, and a stacked levy only where it came to more than nothing.
-- It reads the expense through expense's published `expense.booked` and
-- `expense.levied`, as its reader reads them, and an entry's lines
-- through the journal's `transaction.lines`.
CREATE FUNCTION expense_transaction.lines(ref text, event text)
RETURNS TABLE (account text, side text, cents bigint)
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT x.account, x.side, x.cents
  FROM expense.booked e
  CROSS JOIN LATERAL (
    SELECT 'charge', e.category, 'debit', cella.minor(e.net) + coalesce((
      SELECT sum(t.cents) FROM expense.levied t WHERE t.id = e.id AND transaction.levy_code(t.levy, 'deductible') IS NULL
    ), 0)::bigint
    UNION ALL
    SELECT 'charge', transaction.levy_code(t.levy, 'deductible'), 'debit', t.cents
    FROM expense.levied t
    WHERE t.id = e.id AND (t.levy = 'vat' OR t.cents > 0) AND transaction.levy_code(t.levy, 'deductible') IS NOT NULL
    UNION ALL
    SELECT * FROM (VALUES
      ('charge', transaction.code('staff'), 'credit', e.total),
      ('payment', transaction.code('staff'), 'debit', e.total),
      ('payment', transaction.code('bank'), 'credit', e.total)
    ) v
  ) x (event, account, side, cents)
  WHERE e.id = ref AND x.event = lines.event AND x.cents IS NOT NULL;
END;

-- Whether an entry's lines are exactly those an expense's event posts.
CREATE FUNCTION expense_transaction.posts(entry text, ref text, event text) RETURNS boolean
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT NOT (EXISTS (
      (SELECT l.account, l.side, l.cents FROM expense_transaction.lines(ref, posts.event) l)
      EXCEPT ALL
      (SELECT x.account, x.side, cella.minor(x.amount) FROM transaction.lines x WHERE x.entry = posts.entry)
    ) OR EXISTS (
      (SELECT x.account, x.side, cella.minor(x.amount) FROM transaction.lines x WHERE x.entry = posts.entry)
      EXCEPT ALL
      (SELECT l.account, l.side, l.cents FROM expense_transaction.lines(ref, posts.event) l)
    ));
END;

-- Each guard's WHENs are expense-transaction's rules,
-- shared/models/rules.ts, compiled by its driver, but the one it marks
-- sqlOnly, and its THENs their words, its reason and its fix with the
-- values it read; _tests/conformance.test.ts holds them equal. An expense's
-- event is in the books as it should be: its posting exists, is dated the
-- day of the event, and its lines are exactly the event's. Each reads
-- the entry through the journal's guard query,
-- `transaction.journal_entries`.

-- expense:expense:approve — the approval charged the expense to the books.
CREATE FUNCTION expense_transaction.charged(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN e.id IS NULL THEN 'no expense ' || coalesce(x.expense::text, 'none') || '. Name an expense the coop holds.'
    WHEN p.entry IS NULL
      THEN coalesce(x.expense::text, 'none') || ' posted no ' || coalesce(('charge')::text, 'none') || '. Post the event''s entry with it.'
    WHEN x.entry IS NULL OR x.entry IS DISTINCT FROM p.entry
      THEN 'the write names ' || coalesce(x.entry::text, 'none') || ', not ' || coalesce(p.entry::text, 'none') || ', the entry ' || coalesce(x.expense::text, 'none')
        || '''s ' || coalesce(('charge')::text, 'none') || ' posted. Name the entry the event posted.'
    WHEN t.date IS DISTINCT FROM e.decided
      THEN coalesce(p.entry::text, 'none') || ' is dated ' || coalesce(t.date::text, 'none') || ', not on ' || coalesce(x.expense::text, 'none')
        || '''s ' || coalesce(('charge')::text, 'none') || ', ' || coalesce(e.decided::text, 'none') || '. Date the entry on the day of the event.'
    WHEN NOT expense_transaction.posts(p.entry, x.expense, 'charge')
      THEN coalesce(p.entry::text, 'none') || ' does not post ' || coalesce(x.expense::text, 'none') || '''s '
        || coalesce(('charge')::text, 'none') || '. Post exactly the event''s lines.'
  END
  FROM (SELECT payload ->> 'expense' AS expense, payload ->> 'entry' AS entry) x
  LEFT JOIN expense.booked e ON e.id = x.expense
  LEFT JOIN expense_transaction.posting p ON p.expense = x.expense AND p.event = 'charge'
  LEFT JOIN transaction.journal_entries t ON t.id = p.entry;
END;

-- expense:expense:reimburse — the reimbursement paid it from the bank.
CREATE FUNCTION expense_transaction.paid(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN e.id IS NULL THEN 'no expense ' || coalesce(x.expense::text, 'none') || '. Name an expense the coop holds.'
    WHEN p.entry IS NULL
      THEN coalesce(x.expense::text, 'none') || ' posted no ' || coalesce(('payment')::text, 'none') || '. Post the event''s entry with it.'
    WHEN x.entry IS NULL OR x.entry IS DISTINCT FROM p.entry
      THEN 'the write names ' || coalesce(x.entry::text, 'none') || ', not ' || coalesce(p.entry::text, 'none') || ', the entry ' || coalesce(x.expense::text, 'none')
        || '''s ' || coalesce(('payment')::text, 'none') || ' posted. Name the entry the event posted.'
    WHEN t.date IS DISTINCT FROM e.reimbursed
      THEN coalesce(p.entry::text, 'none') || ' is dated ' || coalesce(t.date::text, 'none') || ', not on ' || coalesce(x.expense::text, 'none')
        || '''s ' || coalesce(('payment')::text, 'none') || ', ' || coalesce(e.reimbursed::text, 'none') || '. Date the entry on the day of the event.'
    WHEN NOT expense_transaction.posts(p.entry, x.expense, 'payment')
      THEN coalesce(p.entry::text, 'none') || ' does not post ' || coalesce(x.expense::text, 'none') || '''s '
        || coalesce(('payment')::text, 'none') || '. Post exactly the event''s lines.'
  END
  FROM (SELECT payload ->> 'expense' AS expense, payload ->> 'entry' AS entry) x
  LEFT JOIN expense.booked e ON e.id = x.expense
  LEFT JOIN expense_transaction.posting p ON p.expense = x.expense AND p.event = 'payment'
  LEFT JOIN transaction.journal_entries t ON t.id = p.entry;
END;

INSERT INTO cella.guard (op, fn, owner) VALUES
  ('expense:expense:approve', 'expense_transaction.charged(jsonb)', 'expense-transaction'),
  ('expense:expense:reimburse', 'expense_transaction.paid(jsonb)', 'expense-transaction');

-- Each guard reads the entry the expense's approval or reimbursement posted, so each op binds the
-- transaction too (architecture/grafts.md, "Permission propagation"): the entry
-- the payload's `entry` names, asked post-approved, the power to post on
-- the assembly's behalf the entry a write carries. Its circle is the
-- expense's it posts, never the entry's own, the assembly's: the entry
-- read through transaction's published query, `transaction.entries`, the
-- expense through expense's, `expense.booked`, never their tables, null where
-- there is none, so a mandate for post-approved reaches only the entries
-- of records in the circles it covers. circle-person's guard judges
-- approve-expense or reimburse-expense over the expense's circle first, then post-approved
-- over the same; an event of no amount posts no entry, its payload's
-- `entry` null, and binds none. post-approved is in none of
-- transaction's reading policies, so it reads nothing, and no action of
-- transaction's asks it, so it posts no free entry.
CREATE FUNCTION expense_transaction.bound(entry text) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT x.circle
  FROM transaction.entries e
  JOIN expense_transaction.posting p ON p.entry = e.id
  JOIN expense.booked x ON x.id = p.expense
  WHERE e.id = bound.entry;
END;

SELECT circle_person.register_binding('expense:expense:approve', 'entry', 'expense_transaction.bound(text)', 'post-approved', 'expense-transaction');
SELECT circle_person.register_binding('expense:expense:reimburse', 'entry', 'expense_transaction.bound(text)', 'post-approved', 'expense-transaction');

GRANT USAGE ON SCHEMA expense_transaction TO cella_app, cella_guards;
GRANT SELECT ON expense_transaction.posting TO cella_app, cella_guards;
GRANT INSERT ON expense_transaction.posting TO cella_app;
