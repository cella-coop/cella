CREATE SCHEMA bill_transaction;

-- Which entry each bill event posted: its approval, which charges it, and
-- its payment. Both sides are referenced by id, with no foreign key into
-- either feat.
-- A link, no record of its own: it keeps no circle and reads where
-- its entry and its bill both read, by core's policy ends.
CREATE TABLE bill_transaction.posting (
  entry text PRIMARY KEY,
  bill text NOT NULL,
  event text NOT NULL CHECK (event IN ('charge', 'payment')),
  UNIQUE (bill, event)
);
COMMENT ON TABLE bill_transaction.posting IS 'link: entry = transaction.entry.id, bill = bill.bill.id';

-- The lines a bill's event posts, each role to its code in the
-- jurisdiction's chart (`transaction.code`): its approval charges its
-- category by the net, and each levy's deductible account by its tax
-- (`transaction.levy_code`), the deductible VAT (`vat-deductible`, 44566
-- in France) by the VAT and each levy the jurisdiction stacks on it,
-- Quebec's QST beside the GST, its own, but a levy no credit recovers,
-- whose tax is charged to the category with the net, as British
-- Columbia's PST is; owed to the supplier (`supplier`, 401) in all; its
-- payment settles what is owed them from the bank (`bank`, 512). It
-- reads the bill through bill's published `bill.booked` and
-- `bill.levied`, as its reader reads them, and an entry's lines through
-- the journal's `transaction.lines`.
CREATE FUNCTION bill_transaction.lines(ref text, event text)
RETURNS TABLE (account text, side text, cents bigint)
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT x.account, x.side, x.cents
  FROM bill.booked b
  CROSS JOIN LATERAL (
    SELECT 'charge', b.category, 'debit', cella.minor(b.net) + coalesce((
      SELECT sum(t.cents) FROM bill.levied t WHERE t.id = b.id AND transaction.levy_code(t.levy, 'deductible') IS NULL
    ), 0)::bigint
    UNION ALL
    SELECT 'charge', transaction.levy_code(t.levy, 'deductible'), 'debit', t.cents
    FROM bill.levied t
    WHERE t.id = b.id AND t.cents > 0 AND transaction.levy_code(t.levy, 'deductible') IS NOT NULL
    UNION ALL
    SELECT * FROM (VALUES
      ('charge', transaction.code('supplier'), 'credit', cella.minor(b.total)),
      ('payment', transaction.code('supplier'), 'debit', cella.minor(b.total)),
      ('payment', transaction.code('bank'), 'credit', cella.minor(b.total))
    ) v
  ) x (event, account, side, cents)
  WHERE b.id = ref AND x.event = lines.event AND x.cents IS NOT NULL;
END;

-- Whether an entry's lines are exactly those a bill's event posts.
CREATE FUNCTION bill_transaction.posts(entry text, ref text, event text) RETURNS boolean
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT NOT (EXISTS (
      (SELECT l.account, l.side, l.cents FROM bill_transaction.lines(ref, posts.event) l)
      EXCEPT ALL
      (SELECT x.account, x.side, cella.minor(x.amount) FROM transaction.lines x WHERE x.entry = posts.entry)
    ) OR EXISTS (
      (SELECT x.account, x.side, cella.minor(x.amount) FROM transaction.lines x WHERE x.entry = posts.entry)
      EXCEPT ALL
      (SELECT l.account, l.side, l.cents FROM bill_transaction.lines(ref, posts.event) l)
    ));
END;

-- Each guard's WHENs are bill-transaction's rules,
-- shared/models/rules.ts, compiled by its driver, but the one it marks
-- sqlOnly; _tests/conformance.test.ts holds them equal. A bill's event
-- is in the books as it should be: its posting exists, is the entry the
-- payload names, so the entry the op binds is its own event's and no
-- other record's, is dated the day of the event, and its lines are
-- exactly the event's. Each reads the
-- entry through the journal's guard query, `transaction.journal_entries`.

-- bill:bill:approve — the approval charged the bill to the books.
CREATE FUNCTION bill_transaction.charged(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN b.id IS NULL THEN 'no bill ' || coalesce(x.bill::text, 'none') || '. Name a bill the coop holds.'
    WHEN p.entry IS NULL THEN coalesce(b.id::text, 'none') || ' posted no entry for the event. Post the event''s entry with it.'
    WHEN x.entry IS NULL OR x.entry IS DISTINCT FROM p.entry
      THEN 'the write names ' || coalesce(x.entry::text, 'none') || ', not ' || coalesce(p.entry::text, 'none') || ', the entry ' || coalesce(b.id::text, 'none') || '''s event posted. Name the entry the event posted.'
    WHEN t.date IS DISTINCT FROM b.approved
      THEN coalesce(p.entry::text, 'none') || ' is dated ' || coalesce(t.date::text, 'none') || ', not ' || coalesce(b.approved::text, 'none') || ', the event''s day. Date the entry on the day of the event.'
    WHEN NOT bill_transaction.posts(p.entry, x.bill, 'charge')
      THEN coalesce(p.entry::text, 'none') || ' does not post ' || coalesce(b.id::text, 'none') || '''s event. Post exactly the event''s lines.'
  END
  FROM (SELECT payload ->> 'bill' AS bill, payload ->> 'entry' AS entry) x
  LEFT JOIN bill.booked b ON b.id = x.bill
  LEFT JOIN bill_transaction.posting p ON p.bill = x.bill AND p.event = 'charge'
  LEFT JOIN transaction.journal_entries t ON t.id = p.entry;
END;

-- bill:bill:pay — the payment paid it from the bank.
CREATE FUNCTION bill_transaction.paid(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN b.id IS NULL THEN 'no bill ' || coalesce(x.bill::text, 'none') || '. Name a bill the coop holds.'
    WHEN p.entry IS NULL THEN coalesce(b.id::text, 'none') || ' posted no entry for the event. Post the event''s entry with it.'
    WHEN x.entry IS NULL OR x.entry IS DISTINCT FROM p.entry
      THEN 'the write names ' || coalesce(x.entry::text, 'none') || ', not ' || coalesce(p.entry::text, 'none') || ', the entry ' || coalesce(b.id::text, 'none') || '''s event posted. Name the entry the event posted.'
    WHEN t.date IS DISTINCT FROM b.paid
      THEN coalesce(p.entry::text, 'none') || ' is dated ' || coalesce(t.date::text, 'none') || ', not ' || coalesce(b.paid::text, 'none') || ', the event''s day. Date the entry on the day of the event.'
    WHEN NOT bill_transaction.posts(p.entry, x.bill, 'payment')
      THEN coalesce(p.entry::text, 'none') || ' does not post ' || coalesce(b.id::text, 'none') || '''s event. Post exactly the event''s lines.'
  END
  FROM (SELECT payload ->> 'bill' AS bill, payload ->> 'entry' AS entry) x
  LEFT JOIN bill.booked b ON b.id = x.bill
  LEFT JOIN bill_transaction.posting p ON p.bill = x.bill AND p.event = 'payment'
  LEFT JOIN transaction.journal_entries t ON t.id = p.entry;
END;

INSERT INTO cella.guard (op, fn, owner) VALUES
  ('bill:bill:approve', 'bill_transaction.charged(jsonb)', 'bill-transaction'),
  ('bill:bill:pay', 'bill_transaction.paid(jsonb)', 'bill-transaction');

-- Each guard reads the entry the bill's approval or payment posted, so each op binds the
-- transaction too (architecture/grafts.md, "Permission propagation"): the entry
-- the payload's `entry` names, asked post-approved, the power to post on
-- the assembly's behalf the entry a write carries. Its circle is the
-- bill's it posts, never the entry's own, the assembly's: the entry
-- read through transaction's published query, `transaction.entries`, the
-- bill through bill's, `bill.booked`, never their tables, null where
-- there is none, so a mandate for post-approved reaches only the entries
-- of records in the circles it covers. circle-person's guard judges
-- approve-bill or pay-supplier over the bill's circle first, then post-approved
-- over the same; an event of no amount posts no entry, its payload's
-- `entry` null, and binds none. post-approved is in none of
-- transaction's reading policies, so it reads nothing, and no action of
-- transaction's asks it, so it posts no free entry.
CREATE FUNCTION bill_transaction.bound(entry text) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT b.circle
  FROM transaction.entries e
  JOIN bill_transaction.posting p ON p.entry = e.id
  JOIN bill.booked b ON b.id = p.bill
  WHERE e.id = bound.entry;
END;

SELECT circle_person.register_binding('bill:bill:approve', 'entry', 'bill_transaction.bound(text)', 'post-approved', 'bill-transaction');
SELECT circle_person.register_binding('bill:bill:pay', 'entry', 'bill_transaction.bound(text)', 'post-approved', 'bill-transaction');

GRANT USAGE ON SCHEMA bill_transaction TO cella_app, cella_guards;
GRANT SELECT ON bill_transaction.posting TO cella_app, cella_guards;
GRANT INSERT ON bill_transaction.posting TO cella_app;
