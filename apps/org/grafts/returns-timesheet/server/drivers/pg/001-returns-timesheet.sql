CREATE SCHEMA returns_timesheet;

-- The minutes each worker worked in a year, from their approved months
-- only, each circle's month holding only that circle's time, summed across
-- circles: the basis on which the portion of a surplus's work share that
-- divides by time worked divides (Code du travail, art. L3324-5;
-- BOI-BIC-PTP-10-30, § 280).
CREATE FUNCTION returns_timesheet.basis(year integer)
RETURNS TABLE (member text, minutes bigint)
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT e.member, sum(e.minutes)::bigint
  FROM timesheet.logged e
  JOIN timesheet.periods p ON p.member = e.member AND p.month = timesheet.month_of(e.day) AND p.circle = e.circle
  WHERE p.approved IS NOT NULL AND e.day >= make_date(basis.year, 1, 1) AND e.day < make_date(basis.year + 1, 1, 1)
  GROUP BY e.member;
END;

-- The portion of a distribution's work share that divides by time worked,
-- split in proportion to each worker's approved minutes that year by
-- `cella.allocate`, so the parts add up to it to the cent, each on the
-- basis `hours` with its minutes for quantity; a part of nothing has no
-- row, and names no currency, minutes being no money.
CREATE FUNCTION returns_timesheet.division(ref text)
RETURNS TABLE (worker text, basis text, quantity bigint, paid_in text, cents bigint)
LANGUAGE sql STABLE
BEGIN ATOMIC
  WITH worked AS (
    SELECT b.member, b.minutes, row_number() OVER (ORDER BY b.member) AS n
    FROM returns.drafted d
    CROSS JOIN LATERAL returns_timesheet.basis(d.year) b
    WHERE d.id = ref AND b.minutes > 0
  ),
  split AS (
    SELECT CASE WHEN returns.portion(ref, 'hours') > 0 AND EXISTS (SELECT FROM worked)
      THEN cella.allocate(cella.amount(returns.portion(ref, 'hours')), (SELECT array_agg(w.minutes ORDER BY w.n) FROM worked w)) END AS hours
  )
  -- Each part for whoever reads it: its worker, a reader of time in the
  -- distribution's circle, a graft's reach and a write, which divides
  -- the whole.
  SELECT w.member, 'hours', w.minutes, NULL::text, s.hours[w.n]
  FROM worked w CROSS JOIN split s, returns.drafted d
  WHERE s.hours[w.n] > 0 AND d.id = ref
    AND ((SELECT circle.whole()) OR d.circle = ANY ((SELECT cella.circles('returns'))::text[]) OR w.member = cella.reader() OR cella.reaches('returns', w.member));
END;

-- The division of time worked, which the returns feat asks when a
-- distribution is approved and whose parts it makes in that write.
SELECT returns.register_division('hours', 'returns_timesheet.division(text)');

-- returns:distribution:approve — the distribution's parts by time
-- worked are exactly its portion divided by the workers' approved minutes
-- that year.
CREATE FUNCTION returns_timesheet.divides(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN EXISTS (
      (SELECT v.worker, v.quantity, v.cents FROM returns_timesheet.division(d.id) v)
      EXCEPT ALL
      (SELECT p.worker, p.quantity, cella.minor(p.amount) FROM returns.allotted p WHERE p.distribution = d.id AND p.basis = 'hours')
    ) OR EXISTS (
      (SELECT p.worker, p.quantity, cella.minor(p.amount) FROM returns.allotted p WHERE p.distribution = d.id AND p.basis = 'hours')
      EXCEPT ALL
      (SELECT v.worker, v.quantity, v.cents FROM returns_timesheet.division(d.id) v)
    ) THEN d.id || '''s parts by time worked are not its portion divided by the minutes approved in ' || d.year || '. Divide it again from the year''s approved minutes.'
  END
  FROM (SELECT payload ->> 'distribution' AS distribution) x
  JOIN returns.drafted d ON d.id = x.distribution;
END;

INSERT INTO cella.guard (op, fn, owner) VALUES ('returns:distribution:approve', 'returns_timesheet.divides(jsonb)', 'returns-timesheet');

GRANT USAGE ON SCHEMA returns_timesheet TO cella_app, cella_guards;
