CREATE SCHEMA invoice_transaction;

-- Which entry each invoice event posted: its issue, each payment, its void.
-- Both sides are referenced by id, with no foreign key into either feat.
-- A link, no record of its own: it keeps no circle and reads where
-- its entry and its invoice both read, by core's policy ends.
CREATE TABLE invoice_transaction.posting (
  entry text PRIMARY KEY,
  invoice text NOT NULL,
  event text NOT NULL CHECK (event IN ('issue', 'payment', 'void')),
  -- The invoice feat's payment, for a payment's posting.
  payment bigint UNIQUE,
  CHECK ((event = 'payment') = (payment IS NOT NULL))
);
COMMENT ON TABLE invoice_transaction.posting IS 'link: entry = transaction.entry.id, invoice = invoice.invoice.id';

CREATE UNIQUE INDEX ON invoice_transaction.posting (invoice, event) WHERE event <> 'payment';

-- The lines an invoice's issue or void posts, each role to its code in
-- the jurisdiction's chart (`transaction.code`): an issue debits clients
-- (`customer`, 411 in France) by the total and credits services
-- (`sales`, 706) by the net and each levy's collected account by its tax
-- (`transaction.levy_code`): the VAT collected (`vat-collected`, 44571)
-- by the VAT, and each levy the jurisdiction stacks on it, Quebec's QST
-- beside the GST, its own; a void's credit note reverses it. Each
-- function here reads the invoice feat and the journal through their
-- published queries, `invoice.booked`, `invoice.levied`,
-- `invoice.received`, `transaction.entries` and `transaction.lines`, as
-- its reader reads them.
CREATE FUNCTION invoice_transaction.lines(ref text, event text)
RETURNS TABLE (account text, side text, cents bigint)
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT x.account,
         CASE WHEN lines.event = 'void' THEN (CASE x.side WHEN 'debit' THEN 'credit' ELSE 'debit' END) ELSE x.side END,
         x.cents
  FROM invoice.booked i
  CROSS JOIN LATERAL (
    SELECT transaction.code('customer'), 'debit', cella.minor(i.total)
    UNION ALL
    SELECT transaction.code('sales'), 'credit', cella.minor(i.net)
    UNION ALL
    SELECT transaction.levy_code(t.levy, 'collected'), 'credit', t.cents
    FROM invoice.levied t
    WHERE t.id = i.id AND t.cents > 0
  ) x (account, side, cents)
  WHERE i.id = ref AND x.cents IS NOT NULL;
END;

-- The lines a payment posts: the bank (`bank`, 512 in France) debited
-- and clients (`customer`, 411) credited by what was received. A payment
-- beyond what is owed leaves the clients' account in credit: the credit
-- owed to them.
CREATE FUNCTION invoice_transaction.payment_lines(ref bigint)
RETURNS TABLE (account text, side text, cents bigint)
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT x.account, x.side, x.cents
  FROM invoice.received p
  CROSS JOIN LATERAL (VALUES
    (transaction.code('bank'), 'debit', cella.minor(p.amount)),
    (transaction.code('customer'), 'credit', cella.minor(p.amount))
  ) x (account, side, cents)
  WHERE p.id = ref;
END;

-- Why an invoice's issue or void is not in the books as it should be, or
-- NULL: the posting exists, is the entry the payload names, `named`, so
-- the entry the op binds is its own event's and no other record's, is
-- dated the day of the event, and its lines are exactly the event's.
CREATE FUNCTION invoice_transaction.unposted(ref text, event text, named text) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN p.entry IS NULL THEN ref || ' posted no ' || unposted.event || ' entry. Post the event''s entry with it.'
    WHEN named IS DISTINCT FROM p.entry
      THEN 'the write names ' || coalesce(named, 'none') || ', not ' || p.entry || ', the entry ' || ref || '''s ' || unposted.event || ' posted. Name the entry the event posted.'
    WHEN e.date IS DISTINCT FROM CASE unposted.event WHEN 'void' THEN i.voided ELSE i.issued END
      THEN p.entry || ' is not dated on ' || ref || '''s ' || unposted.event || '. Date the entry on the day of the event.'
    WHEN EXISTS (
      (SELECT l.account, l.side, l.cents FROM invoice_transaction.lines(ref, unposted.event) l)
      EXCEPT ALL
      (SELECT t.account, t.side, cella.minor(t.amount) FROM transaction.lines t WHERE t.entry = p.entry)
    ) OR EXISTS (
      (SELECT t.account, t.side, cella.minor(t.amount) FROM transaction.lines t WHERE t.entry = p.entry)
      EXCEPT ALL
      (SELECT l.account, l.side, l.cents FROM invoice_transaction.lines(ref, unposted.event) l)
    ) THEN p.entry || ' does not post ' || ref || '''s ' || unposted.event || '. Post exactly the event''s lines.'
  END
  FROM invoice.booked i
  LEFT JOIN invoice_transaction.posting p ON p.invoice = i.id AND p.event = unposted.event
  LEFT JOIN transaction.entries e ON e.id = p.entry
  WHERE i.id = ref;
END;

-- invoice:invoice:issue — the issue is in the books.
CREATE FUNCTION invoice_transaction.issued(payload jsonb) RETURNS text
LANGUAGE sql STABLE
RETURN invoice_transaction.unposted(payload ->> 'invoice', 'issue', payload ->> 'entry');

-- invoice:invoice:void — the credit note is in the books.
CREATE FUNCTION invoice_transaction.voided(payload jsonb) RETURNS text
LANGUAGE sql STABLE
RETURN invoice_transaction.unposted(payload ->> 'invoice', 'void', payload ->> 'entry');

INSERT INTO cella.guard (op, fn, owner) VALUES
  ('invoice:invoice:issue', 'invoice_transaction.issued(jsonb)', 'invoice-transaction'),
  ('invoice:invoice:void', 'invoice_transaction.voided(jsonb)', 'invoice-transaction');

-- Each guard reads the entry the invoice's issue or void posted, so each op binds the
-- transaction too (architecture/grafts.md, "Permission propagation"): the entry
-- the payload's `entry` names, asked post-approved, the power to post on
-- the assembly's behalf the entry a write carries. Its circle is the
-- invoice's it posts, never the entry's own, the assembly's: the entry
-- read through transaction's published query, `transaction.entries`, the
-- invoice through invoice's, `invoice.booked`, never their tables, null where
-- there is none, so a mandate for post-approved reaches only the entries
-- of records in the circles it covers. circle-person's guard judges
-- issue-invoice over the invoice's circle first, then post-approved
-- over the same; an event of no amount posts no entry, its payload's
-- `entry` null, and binds none. post-approved is in none of
-- transaction's reading policies, so it reads nothing, and no action of
-- transaction's asks it, so it posts no free entry.
CREATE FUNCTION invoice_transaction.bound(entry text) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT i.circle
  FROM transaction.entries e
  JOIN invoice_transaction.posting p ON p.entry = e.id
  JOIN invoice.booked i ON i.id = p.invoice
  WHERE e.id = bound.entry;
END;

SELECT circle_person.register_binding('invoice:invoice:issue', 'entry', 'invoice_transaction.bound(text)', 'post-approved', 'invoice-transaction');
SELECT circle_person.register_binding('invoice:invoice:void', 'entry', 'invoice_transaction.bound(text)', 'post-approved', 'invoice-transaction');

GRANT USAGE ON SCHEMA invoice_transaction TO cella_app, cella_guards;
GRANT SELECT ON invoice_transaction.posting TO cella_app, cella_guards;
GRANT INSERT ON invoice_transaction.posting TO cella_app;
