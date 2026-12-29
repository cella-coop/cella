CREATE SCHEMA employment;

-- Someone the coop employs, member or not, by the address they sign
-- with: their job, the contract they hold, the days it runs from and to,
-- both included, and the time it asks of them a week, in minutes. A
-- permanent contract runs until the worker leaves; a fixed-term one, or
-- an apprenticeship, names its last day. `hired` is the day the hire was
-- recorded. Who they are is the person's, the core this feat nests in;
-- whether they are a member, membership's;
-- their pay, employment-payslip's; their time, employment-timesheet's.
-- `membership` is the circle membership of their working circle the hire
-- made, core's seat by its id, which the standing reads; no foreign key
-- crosses out of the slice to it.
CREATE TABLE employment.worker (
  circle text NOT NULL DEFAULT circle.assembly() REFERENCES circle.circle,
  address text PRIMARY KEY,
  name text,
  job text NOT NULL CHECK (job <> ''),
  contract text NOT NULL CHECK (contract IN ('permanent', 'fixed-term', 'apprenticeship')),
  start date NOT NULL,
  until date,
  minutes integer NOT NULL CHECK (minutes > 0 AND minutes <= 48 * 60),
  hired date NOT NULL,
  membership bigint,
  CHECK (until IS NULL OR until >= start),
  CHECK (contract = 'permanent' OR until IS NOT NULL)
);

-- Whether a worker is employed on a day, and in any day of a month,
-- `YYYY-MM`.
CREATE FUNCTION employment.employed(address text, day date) RETURNS boolean
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT EXISTS (
    SELECT FROM employment.worker w
    WHERE w.address = employed.address AND w.start <= employed.day AND (w.until IS NULL OR w.until >= employed.day)
  );
END;

CREATE FUNCTION employment.employed_in(address text, month text) RETURNS boolean
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT EXISTS (
    SELECT FROM employment.worker w
    WHERE w.address = employed_in.address
      AND w.start < (to_date(employed_in.month || '-01', 'YYYY-MM-DD') + interval '1 month')::date
      AND (w.until IS NULL OR w.until >= to_date(employed_in.month || '-01', 'YYYY-MM-DD'))
  );
END;

-- Each WHEN of employment.hires is employment's rules,
-- shared/models/rules.ts, compiled by its driver;
-- _tests/conformance.test.ts holds them equal.

-- employment:worker:hire — the write recorded the worker's hire on the
-- verdict date, with the contract its payload names; it names a working
-- circle that is not the root circle, whose members are the membership
-- feat's, and one the scope holds; and it made the worker a plain member
-- of that circle from the verdict date by core's published circle
-- membership write, the circle membership the worker keeps. The last
-- three read core circle's records, rules marked sqlOnly.
CREATE FUNCTION employment.hires(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN w.address IS NULL OR w.hired IS DISTINCT FROM cella.verdict_date()
      THEN 'the write did not hire the worker. Hire them today, as a new worker.'
    WHEN w.contract IS DISTINCT FROM p.contract OR w.start IS DISTINCT FROM p.start OR w.until IS DISTINCT FROM p.until
      OR w.minutes IS DISTINCT FROM p.minutes
      THEN 'the worker''s contract is not what the write names. Hire them on the contract the write names.'
    WHEN p.working IS NULL OR p.working = circle.assembly()
      THEN 'the worker is hired into no working circle. Name the circle they work in, which is not the root circle.'
    WHEN NOT EXISTS (SELECT FROM circle.circle c WHERE c.id = p.working)
      THEN 'the scope holds no circle ' || coalesce(p.working::text, 'none') || '. Name a circle the scope holds as the one they work in.'
    WHEN NOT EXISTS (
      SELECT FROM circle.member m
      WHERE m.id = w.membership AND m.circle = p.working AND m.person = w.address AND m.role IS NULL
        AND m.since = cella.verdict_date() AND m.until IS NULL
    ) THEN 'the write did not make the worker a member of ' || coalesce(p.working::text, 'none') || '. Make them a member of the circle they work in, in the hire''s own write.'
  END
  FROM (
    SELECT payload ->> 'worker' AS worker, payload ->> 'contract' AS contract, (payload ->> 'start')::date AS start,
           (payload ->> 'until')::date AS until, (payload ->> 'minutes')::integer AS minutes, payload ->> 'working' AS working
  ) p
  LEFT JOIN employment.worker w ON w.address = p.worker;
END;

INSERT INTO cella.guard (op, fn, owner) VALUES
  ('employment:worker:hire', 'employment.hires(jsonb)', 'employment');

GRANT USAGE ON SCHEMA employment TO cella_app, cella_guards;
GRANT SELECT ON employment.worker TO cella_app, cella_guards;
GRANT INSERT ON employment.worker TO cella_app;

-- Every employee's right is held by those employed on the day, as
-- core's person asks of each right.
SELECT person.register_right('employee', 'employment.employed(text, date)', 'employment');

-- What the grafts joining employment call, published as its queries
-- (architecture/package.md, "Queries in SQL").
COMMENT ON FUNCTION employment.employed_in(text, text) IS 'query: whether a worker is employed in any day of a month';
COMMENT ON FUNCTION employment.employed(text, date) IS 'query: whether a worker is employed on a day';
