CREATE SCHEMA payslip_transaction;

-- Which entry each pay run posted: its approval, which accrues the pay,
-- and its payment from the bank. A run carried over from before the books
-- moved here posted both in one entry. Both sides are referenced by id,
-- with no foreign key into either feat.
-- A link, no record of its own: it keeps no circle and reads where
-- its entry and its run both read, by core's policy ends.
CREATE TABLE payslip_transaction.posting (
  entry text PRIMARY KEY,
  month text NOT NULL,
  event text NOT NULL CHECK (event IN ('accrual', 'payment', 'carried')),
  UNIQUE (month, event)
);
COMMENT ON TABLE payslip_transaction.posting IS 'link: entry = transaction.entry.id, month = payslip.run.month';

-- The lines a run's event posts, each role to its code in the
-- jurisdiction's chart (`transaction.code`): its approval charges gross
-- pay (`wages`, 641 in France) and the employer's contributions
-- (`social-charges`, 645), owed to the members as net pay (`staff`, 421)
-- and to the social funds as both parties' contributions (`social`, 431);
-- its payment settles both from the bank (`bank`, 512).
-- A run's payslips are in one currency (`payslip.currency`), and the
-- journal is held to the base (`books_in_base`), so its sums are like
-- with like. Its functions read the payslip feat and the journal
-- through their published queries, `payslip.booked`, `payslip.runs`,
-- `transaction.entries` and `transaction.lines`, as their reader reads
-- them; its guards read the entry through the journal's guard query,
-- `transaction.journal_entries`.
CREATE FUNCTION payslip_transaction.lines(ref text, event text)
RETURNS TABLE (account text, side text, cents bigint)
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT x.account, x.side, x.cents
  FROM (
    SELECT sum(cella.minor(p.gross)) AS gross, sum(cella.minor(p.employee)) AS employee,
           sum(cella.minor(p.employer)) AS employer, sum(cella.minor(p.net)) AS net
    FROM payslip.booked p WHERE p.month = ref
  ) t
  CROSS JOIN LATERAL (VALUES
    ('accrual', transaction.code('wages'), 'debit', t.gross),
    ('accrual', transaction.code('social-charges'), 'debit', t.employer),
    ('accrual', transaction.code('staff'), 'credit', t.net),
    ('accrual', transaction.code('social'), 'credit', t.employee + t.employer),
    ('payment', transaction.code('staff'), 'debit', t.net),
    ('payment', transaction.code('social'), 'debit', t.employee + t.employer),
    ('payment', transaction.code('bank'), 'credit', t.net + t.employee + t.employer)
  ) x (event, account, side, cents)
  WHERE x.event = lines.event AND x.cents > 0;
END;

-- Why a run's event is not in the books as it should be, or NULL: its
-- posting exists, its accrual is dated the run's last day and its payment
-- the day it was paid, and its lines are exactly the event's.
CREATE FUNCTION payslip_transaction.unposted(ref text, event text) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN r.month IS NULL THEN 'no run for ' || coalesce(ref, 'the month')
    WHEN p.entry IS NULL THEN ref || '''s run posted no ' || unposted.event
    WHEN e.date IS DISTINCT FROM CASE unposted.event WHEN 'accrual' THEN payslip.after(ref) - 1 ELSE r.paid END
      THEN p.entry || ' is not dated on ' || ref || '''s ' || unposted.event
    WHEN EXISTS (
      (SELECT l.account, l.side, l.cents FROM payslip_transaction.lines(ref, unposted.event) l)
      EXCEPT ALL
      (SELECT t.account, t.side, cella.minor(t.amount) FROM transaction.lines t WHERE t.entry = p.entry)
    ) OR EXISTS (
      (SELECT t.account, t.side, cella.minor(t.amount) FROM transaction.lines t WHERE t.entry = p.entry)
      EXCEPT ALL
      (SELECT l.account, l.side, l.cents FROM payslip_transaction.lines(ref, unposted.event) l)
    ) THEN p.entry || ' does not post ' || ref || '''s ' || unposted.event
  END
  FROM (SELECT 1) one
  LEFT JOIN payslip.runs r ON r.month = ref
  LEFT JOIN payslip_transaction.posting p ON p.month = ref AND p.event = unposted.event
  LEFT JOIN transaction.entries e ON e.id = p.entry;
END;

-- Each guard's WHENs are payslip-transaction's rules,
-- shared/models/rules.ts, compiled by its driver, but the last two,
-- whether the entry lacks a line of the event's and whether what it
-- carries beyond them is a graft's lines in balance, which `unposted`
-- judges over several records, sqlOnly, each a WHEN on what it answers;
-- and its THENs their words, its reason and its fix with the values it
-- read; _tests/conformance.test.ts holds them equal. Each reaches its
-- last two WHENs past the three `unposted` tries first, so they refuse
-- there by its lines alone.

-- payslip:run:approve — the approval accrued the run's pay in the books.
CREATE FUNCTION payslip_transaction.accrued(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN r.month IS NULL THEN 'no run for ' || coalesce(x.month::text, 'none') || '. Prepare the month''s run first.'
    WHEN p.entry IS NULL
      THEN coalesce(x.month::text, 'none') || '''s run posted no ' || coalesce(('accrual')::text, 'none') || '. Post the event in the books in the same write.'
    WHEN x.entry IS NULL OR x.entry IS DISTINCT FROM p.entry
      THEN 'the write names ' || coalesce(x.entry::text, 'none') || ', not ' || coalesce(p.entry::text, 'none') || ', the entry ' || coalesce(x.month::text, 'none')
        || '''s ' || coalesce(('accrual')::text, 'none') || ' posted. Name the entry the event posted.'
    WHEN e.date IS DISTINCT FROM payslip.after(r.month) - 1
      THEN coalesce(p.entry::text, 'none') || ' is dated ' || coalesce(e.date::text, 'none') || ', not on ' || coalesce(x.month::text, 'none')
        || '''s ' || coalesce(('accrual')::text, 'none') || ', ' || coalesce((payslip.after(r.month) - 1)::text, 'none')
        || '. Date its accrual on the run''s last day, its payment on the day it was paid.'
    WHEN payslip_transaction.unposted(x.month, 'accrual') LIKE '% does not post %'
      THEN coalesce(p.entry::text, 'none') || ' does not post ' || coalesce(x.month::text, 'none') || '''s '
        || coalesce(('accrual')::text, 'none') || '. Post exactly the event''s lines.'
    WHEN payslip_transaction.unposted(x.month, 'accrual') IS NOT NULL
      THEN coalesce(p.entry::text, 'none') || ' posts more than ' || coalesce(x.month::text, 'none') || '''s '
        || coalesce(('accrual')::text, 'none') || ', and not in balance away from its own accounts and the bank. Post a graft''s added lines in balance, crediting neither the bank nor the event''s own accounts.'
  END
  FROM (SELECT payload ->> 'month' AS month, payload ->> 'entry' AS entry) x
  LEFT JOIN payslip.runs r ON r.month = x.month
  LEFT JOIN payslip_transaction.posting p ON p.month = x.month AND p.event = 'accrual'
  LEFT JOIN transaction.journal_entries e ON e.id = p.entry;
END;

-- payslip:run:pay — the payment settled it from the bank.
CREATE FUNCTION payslip_transaction.paid(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN r.month IS NULL THEN 'no run for ' || coalesce(x.month::text, 'none') || '. Prepare the month''s run first.'
    WHEN p.entry IS NULL
      THEN coalesce(x.month::text, 'none') || '''s run posted no ' || coalesce(('payment')::text, 'none') || '. Post the event in the books in the same write.'
    WHEN x.entry IS NULL OR x.entry IS DISTINCT FROM p.entry
      THEN 'the write names ' || coalesce(x.entry::text, 'none') || ', not ' || coalesce(p.entry::text, 'none') || ', the entry ' || coalesce(x.month::text, 'none')
        || '''s ' || coalesce(('payment')::text, 'none') || ' posted. Name the entry the event posted.'
    WHEN e.date IS DISTINCT FROM r.paid
      THEN coalesce(p.entry::text, 'none') || ' is dated ' || coalesce(e.date::text, 'none') || ', not on ' || coalesce(x.month::text, 'none')
        || '''s ' || coalesce(('payment')::text, 'none') || ', ' || coalesce(r.paid::text, 'none')
        || '. Date its accrual on the run''s last day, its payment on the day it was paid.'
    WHEN payslip_transaction.unposted(x.month, 'payment') LIKE '% does not post %'
      THEN coalesce(p.entry::text, 'none') || ' does not post ' || coalesce(x.month::text, 'none') || '''s '
        || coalesce(('payment')::text, 'none') || '. Post exactly the event''s lines.'
    WHEN payslip_transaction.unposted(x.month, 'payment') IS NOT NULL
      THEN coalesce(p.entry::text, 'none') || ' posts more than ' || coalesce(x.month::text, 'none') || '''s '
        || coalesce(('payment')::text, 'none') || ', and not in balance away from its own accounts and the bank. Post a graft''s added lines in balance, crediting neither the bank nor the event''s own accounts.'
  END
  FROM (SELECT payload ->> 'month' AS month, payload ->> 'entry' AS entry) x
  LEFT JOIN payslip.runs r ON r.month = x.month
  LEFT JOIN payslip_transaction.posting p ON p.month = x.month AND p.event = 'payment'
  LEFT JOIN transaction.journal_entries e ON e.id = p.entry;
END;

INSERT INTO cella.guard (op, fn, owner) VALUES
  ('payslip:run:approve', 'payslip_transaction.accrued(jsonb)', 'payslip-transaction'),
  ('payslip:run:pay', 'payslip_transaction.paid(jsonb)', 'payslip-transaction');

-- Each guard reads the entry the run's approval or payment posted, so each op binds the
-- transaction too (architecture/grafts.md, "Permission propagation"): the entry
-- the payload's `entry` names, asked post-approved, the power to post on
-- the assembly's behalf the entry a write carries. Its circle is the
-- run's it posts, never the entry's own, the assembly's: the entry
-- read through transaction's published query, `transaction.entries`, the
-- run through payslip's, `payslip.runs`, never their tables, null where
-- there is none, so a mandate for post-approved reaches only the entries
-- of records in the circles it covers. circle-person's guard judges
-- approve-payroll or pay-payroll over the run's circle first, then post-approved
-- over the same; an event of no amount posts no entry, its payload's
-- `entry` null, and binds none. post-approved is in none of
-- transaction's reading policies, so it reads nothing, and no action of
-- transaction's asks it, so it posts no free entry.
CREATE FUNCTION payslip_transaction.bound(entry text) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT r.circle
  FROM transaction.entries e
  JOIN payslip_transaction.posting p ON p.entry = e.id
  JOIN payslip.runs r ON r.month = p.month
  WHERE e.id = bound.entry;
END;

SELECT circle_person.register_binding('payslip:run:approve', 'entry', 'payslip_transaction.bound(text)', 'post-approved', 'payslip-transaction');
SELECT circle_person.register_binding('payslip:run:pay', 'entry', 'payslip_transaction.bound(text)', 'post-approved', 'payslip-transaction');

GRANT USAGE ON SCHEMA payslip_transaction TO cella_app, cella_guards;
GRANT SELECT ON payslip_transaction.posting TO cella_app, cella_guards;
GRANT INSERT ON payslip_transaction.posting TO cella_app;
