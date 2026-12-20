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
-- category by the net and deductible VAT (`vat-deductible`, 44566 in
-- France) by the VAT, owed to the supplier (`supplier`, 401) in all; its
-- payment settles what is owed them from the bank (`bank`, 512). It
-- reads the bill through bill's published `bill.booked`, as its reader
-- reads it, and an entry's lines through the journal's `transaction.lines`.
CREATE FUNCTION bill_transaction.lines(ref text, event text)
RETURNS TABLE (account text, side text, cents bigint)
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT x.account, x.side, x.cents
  FROM bill.booked b
  CROSS JOIN LATERAL (VALUES
    ('charge', b.category, 'debit', cella.minor(b.net)),
    ('charge', transaction.code('vat-deductible'), 'debit', cella.minor(b.vat)),
    ('charge', transaction.code('supplier'), 'credit', cella.minor(b.total)),
    ('payment', transaction.code('supplier'), 'debit', cella.minor(b.total)),
    ('payment', transaction.code('bank'), 'credit', cella.minor(b.total))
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
-- is in the books as it should be: its posting exists, is dated the day
-- of the event, and its lines are exactly the event's. Each reads the
-- entry through the journal's guard query, `transaction.journal_entries`.

-- bill:bill:approve — the approval charged the bill to the books.
CREATE FUNCTION bill_transaction.charged(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN b.id IS NULL THEN 'no bill ' || coalesce(x.bill::text, 'none') || '. Name a bill the coop holds.'
    WHEN p.entry IS NULL THEN coalesce(b.id::text, 'none') || ' posted no entry for the event. Post the event''s entry with it.'
    WHEN t.date IS DISTINCT FROM b.approved
      THEN coalesce(p.entry::text, 'none') || ' is dated ' || coalesce(t.date::text, 'none') || ', not ' || coalesce(b.approved::text, 'none') || ', the event''s day. Date the entry on the day of the event.'
    WHEN NOT bill_transaction.posts(p.entry, x.bill, 'charge')
      THEN coalesce(p.entry::text, 'none') || ' does not post ' || coalesce(b.id::text, 'none') || '''s event. Post exactly the event''s lines.'
  END
  FROM (SELECT payload ->> 'bill' AS bill) x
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
    WHEN t.date IS DISTINCT FROM b.paid
      THEN coalesce(p.entry::text, 'none') || ' is dated ' || coalesce(t.date::text, 'none') || ', not ' || coalesce(b.paid::text, 'none') || ', the event''s day. Date the entry on the day of the event.'
    WHEN NOT bill_transaction.posts(p.entry, x.bill, 'payment')
      THEN coalesce(p.entry::text, 'none') || ' does not post ' || coalesce(b.id::text, 'none') || '''s event. Post exactly the event''s lines.'
  END
  FROM (SELECT payload ->> 'bill' AS bill) x
  LEFT JOIN bill.booked b ON b.id = x.bill
  LEFT JOIN bill_transaction.posting p ON p.bill = x.bill AND p.event = 'payment'
  LEFT JOIN transaction.journal_entries t ON t.id = p.entry;
END;

INSERT INTO cella.guard (op, fn, owner) VALUES
  ('bill:bill:approve', 'bill_transaction.charged(jsonb)', 'bill-transaction'),
  ('bill:bill:pay', 'bill_transaction.paid(jsonb)', 'bill-transaction');

GRANT USAGE ON SCHEMA bill_transaction TO cella_app, cella_guards;
GRANT SELECT ON bill_transaction.posting TO cella_app, cella_guards;
GRANT INSERT ON bill_transaction.posting TO cella_app;
