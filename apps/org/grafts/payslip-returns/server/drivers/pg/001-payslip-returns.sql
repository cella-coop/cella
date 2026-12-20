CREATE SCHEMA payslip_returns;

-- The currencies of the salaries in force on the first of each month of
-- a year, which `basis` counts, in order, none for a year of none.
CREATE FUNCTION payslip_returns.currencies(year integer) RETURNS text[]
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT coalesce(array_agg(DISTINCT s.currency::text ORDER BY s.currency::text), '{}')
  FROM generate_series(1, 12) AS m (n)
  CROSS JOIN LATERAL (
    SELECT DISTINCT ON (x.member) x.member, x.until, x.currency
    FROM payslip.salaries x
    WHERE x.since <= make_date(currencies.year, m.n, 1)
    ORDER BY x.member, x.since DESC
  ) s
  WHERE s.until IS NULL OR s.until >= make_date(currencies.year, m.n, 1);
END;

-- What each worker was paid in a year, gross, in cents: their salary in
-- force on the first of each of its months, so none for a month after it
-- ended. The basis on which a surplus's work share divides when the
-- statutes divide it by pay (Code du travail, art. L3324-5). None where
-- the year's salaries name several currencies (`currencies`): pay is
-- compared in one currency, never across unlike ones, until foreign
-- exchange is built, and `divides` refuses such a division by pay.
CREATE FUNCTION payslip_returns.basis(year integer)
RETURNS TABLE (member text, cents bigint)
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT s.member, sum(s.gross)::bigint
  FROM generate_series(1, 12) AS m (n)
  CROSS JOIN LATERAL (
    SELECT DISTINCT ON (x.member) x.member, x.until, cella.minor(x.gross) AS gross
    FROM payslip.salaries x
    WHERE x.since <= make_date(basis.year, m.n, 1)
    ORDER BY x.member, x.since DESC
  ) s
  WHERE (s.until IS NULL OR s.until >= make_date(basis.year, m.n, 1))
    AND cardinality(payslip_returns.currencies(basis.year)) <= 1
  GROUP BY s.member;
END;

-- The work share's portions that divide by pay and in equal parts (Code
-- du travail, art. L3324-5): by pay, in proportion to what each was paid,
-- among the workers paid more than nothing in the surplus's year; in
-- equal parts, one each, among every worker with a salary in force on
-- some day of the year, whatever it pays (loi n° 78-763, art. 33, 3°):
-- the salary in force on its first day, unless it ended before, or one
-- from a later day of it. Each portion is split by `cella.allocate`, so
-- its parts add up to it to the cent; a part of nothing has no row. A
-- part by pay names the currency its quantity was paid in, the one of the
-- year's salaries, which need not be the distribution's; a part in equal
-- parts names none.
CREATE FUNCTION payslip_returns.division(ref text)
RETURNS TABLE (worker text, basis text, quantity bigint, paid_in text, cents bigint)
LANGUAGE sql STABLE
BEGIN ATOMIC
  WITH paid AS (
    SELECT b.member, b.cents, row_number() OVER (ORDER BY b.member) AS n
    FROM returns.drafted d
    CROSS JOIN LATERAL payslip_returns.basis(d.year) b
    WHERE d.id = ref AND b.cents > 0
  ),
  employed AS (
    SELECT e.member, row_number() OVER (ORDER BY e.member) AS n
    FROM (
      SELECT DISTINCT x.member
      FROM returns.drafted d
      JOIN payslip.salaries x ON (x.since > make_date(d.year, 1, 1) AND x.since <= make_date(d.year, 12, 31))
        OR ((x.until IS NULL OR x.until >= make_date(d.year, 1, 1))
          AND x.since = (SELECT max(y.since) FROM payslip.salaries y WHERE y.member = x.member AND y.since <= make_date(d.year, 1, 1)))
      WHERE d.id = ref
    ) e
  ),
  split AS (
    SELECT
      (SELECT c[1] FROM returns.drafted d, payslip_returns.currencies(d.year) c WHERE d.id = ref) AS paid_in,
      CASE WHEN returns.portion(ref, 'salary') > 0 AND EXISTS (SELECT FROM paid)
        THEN cella.allocate(cella.amount(returns.portion(ref, 'salary')), (SELECT array_agg(p.cents ORDER BY p.n) FROM paid p)) END AS salary,
      CASE WHEN returns.portion(ref, 'equal') > 0 AND EXISTS (SELECT FROM employed)
        THEN cella.allocate(cella.amount(returns.portion(ref, 'equal')), (SELECT array_agg(1::bigint ORDER BY e.n) FROM employed e)) END AS equal
  ),
  parts AS (
    SELECT x.member, 'salary' AS basis, x.cents AS quantity, s.paid_in, s.salary[x.n] AS cents FROM paid x CROSS JOIN split s WHERE s.salary[x.n] > 0
    UNION ALL
    SELECT x.member, 'equal', 1::bigint, NULL::text, s.equal[x.n] FROM employed x CROSS JOIN split s WHERE s.equal[x.n] > 0
  )
  -- Each part for whoever reads it: its worker, a reader of pay in the
  -- distribution's circle, a graft's reach and a write, which divides
  -- the whole.
  SELECT p.member, p.basis, p.quantity, p.paid_in, p.cents
  FROM parts p, returns.drafted d
  WHERE d.id = ref
    AND ((SELECT circle.whole()) OR d.circle = ANY ((SELECT cella.circles('returns'))::text[]) OR p.member = cella.reader() OR cella.reaches('returns', p.member));
END;

-- The division of pay and of equal parts, which the returns feat asks
-- when a distribution is approved and whose parts it makes in that write.
SELECT returns.register_division('salary', 'payslip_returns.division(text)');
SELECT returns.register_division('equal', 'payslip_returns.division(text)');

-- Its WHENs read several records, so the guard is SQL's alone, listed
-- sqlOnly by its driver, server/drivers/pg/rules.ts.

-- returns:distribution:approve — the distribution's parts by pay and in
-- equal parts are exactly its portions divided among the workers with a
-- salary that year, and a portion by pay is divided only where the
-- year's salaries are in one currency.
CREATE FUNCTION payslip_returns.divides(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN returns.portion(d.id, 'salary') > 0 AND cardinality(payslip_returns.currencies(d.year)) > 1
      THEN d.id || ' divides its work share by pay, and ' || d.year || '''s salaries are in '
        || array_to_string(payslip_returns.currencies(d.year), ' and ')
        || ': pay is compared in one currency, and foreign exchange is not yet supported. Pay every salary of '
        || d.year || ' in one currency.'
    WHEN EXISTS (
      (SELECT v.worker, v.basis, v.quantity, v.paid_in, v.cents FROM payslip_returns.division(d.id) v)
      EXCEPT ALL
      (SELECT p.worker, p.basis, p.quantity, p.paid_in::text, cella.minor(p.amount) FROM returns.allotted p WHERE p.distribution = d.id AND p.basis IN ('salary', 'equal'))
    ) OR EXISTS (
      (SELECT p.worker, p.basis, p.quantity, p.paid_in::text, cella.minor(p.amount) FROM returns.allotted p WHERE p.distribution = d.id AND p.basis IN ('salary', 'equal'))
      EXCEPT ALL
      (SELECT v.worker, v.basis, v.quantity, v.paid_in, v.cents FROM payslip_returns.division(d.id) v)
    ) THEN d.id || '''s parts by pay and in equal parts are not its work share divided among those with a salary in ' || d.year || '. Divide it again from the year''s salaries.'
  END
  FROM (SELECT payload ->> 'distribution' AS distribution) x
  JOIN returns.drafted d ON d.id = x.distribution;
END;

INSERT INTO cella.guard (op, fn, owner) VALUES ('returns:distribution:approve', 'payslip_returns.divides(jsonb)', 'payslip-returns');

-- Each worker's part of a distribution's work share by pay, as it divides
-- now: before the approval, what it would give; once approved, its parts
-- are the returns feat's. What each was paid is in `paid_in`, the year's
-- salaries' currency; their part in `currency`, the distribution's.
-- It reads each distribution through returns' published query,
-- `returns.drafted`, and keeps each part for whoever reads it: its worker,
-- a reader of the distribution, a graft's reach and a write. `work_share`
-- reads it as its reader.
CREATE FUNCTION payslip_returns.work_shares()
RETURNS TABLE (distribution text, member text, basis bigint, amount bigint, paid_in text, currency text)
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT d.id, v.worker, v.quantity, v.cents, v.paid_in, d.currency::text
  FROM returns.drafted d
  CROSS JOIN LATERAL payslip_returns.division(d.id) v
  WHERE v.basis = 'salary'
    AND ((SELECT circle.whole()) OR d.circle = ANY ((SELECT cella.circles('returns'))::text[]) OR v.worker = cella.reader() OR cella.reaches('returns', v.worker));
END;

CREATE VIEW payslip_returns.work_share WITH (security_invoker = true) AS
SELECT s.distribution, s.member, s.basis, s.amount, s.paid_in, s.currency
FROM payslip_returns.work_shares() s;

GRANT USAGE ON SCHEMA payslip_returns TO cella_app, cella_guards;
GRANT SELECT ON payslip_returns.work_share TO cella_app, cella_guards;
