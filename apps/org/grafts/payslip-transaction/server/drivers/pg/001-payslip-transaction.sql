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
-- shared/models/rules.ts, compiled by its driver, but the last, whether
-- the entry's lines are the event's, which `unposted` judges over several
-- records, sqlOnly; _tests/conformance.test.ts holds them equal. Each
-- reaches its last WHEN past the three `unposted` tries first, so it
-- refuses there by its lines alone.

-- payslip:run:approve — the approval accrued the run's pay in the books.
CREATE FUNCTION payslip_transaction.accrued(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN r.month IS NULL THEN 'no run for ' || coalesce(x.month, 'the month')
    WHEN p.entry IS NULL THEN x.month || '''s run posted no accrual'
    WHEN e.date IS DISTINCT FROM payslip.after(r.month) - 1 THEN p.entry || ' is not dated on ' || x.month || '''s accrual'
    WHEN payslip_transaction.unposted(x.month, 'accrual') IS NOT NULL THEN payslip_transaction.unposted(x.month, 'accrual')
  END
  FROM (SELECT payload ->> 'month' AS month) x
  LEFT JOIN payslip.runs r ON r.month = x.month
  LEFT JOIN payslip_transaction.posting p ON p.month = x.month AND p.event = 'accrual'
  LEFT JOIN transaction.journal_entries e ON e.id = p.entry;
END;

-- payslip:run:pay — the payment settled it from the bank.
CREATE FUNCTION payslip_transaction.paid(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN r.month IS NULL THEN 'no run for ' || coalesce(x.month, 'the month')
    WHEN p.entry IS NULL THEN x.month || '''s run posted no payment'
    WHEN e.date IS DISTINCT FROM r.paid THEN p.entry || ' is not dated on ' || x.month || '''s payment'
    WHEN payslip_transaction.unposted(x.month, 'payment') IS NOT NULL THEN payslip_transaction.unposted(x.month, 'payment')
  END
  FROM (SELECT payload ->> 'month' AS month) x
  LEFT JOIN payslip.runs r ON r.month = x.month
  LEFT JOIN payslip_transaction.posting p ON p.month = x.month AND p.event = 'payment'
  LEFT JOIN transaction.journal_entries e ON e.id = p.entry;
END;

INSERT INTO cella.guard (op, fn, owner) VALUES
  ('payslip:run:approve', 'payslip_transaction.accrued(jsonb)', 'payslip-transaction'),
  ('payslip:run:pay', 'payslip_transaction.paid(jsonb)', 'payslip-transaction');

GRANT USAGE ON SCHEMA payslip_transaction TO cella_app, cella_guards;
GRANT SELECT ON payslip_transaction.posting TO cella_app, cella_guards;
GRANT INSERT ON payslip_transaction.posting TO cella_app;
