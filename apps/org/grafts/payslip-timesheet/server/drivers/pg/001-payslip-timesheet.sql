CREATE SCHEMA payslip_timesheet;

-- The minutes a member logged in a month.
CREATE FUNCTION payslip_timesheet.minutes(member text, month text) RETURNS integer
LANGUAGE sql STABLE
RETURN (
  SELECT coalesce(sum(e.minutes), 0)::integer FROM timesheet.logged e
  WHERE e.member = minutes.member AND timesheet.month_of(e.day) = minutes.month
);

-- Its WHENs read several records, so the guard is SQL's alone, listed
-- sqlOnly by its driver, server/drivers/pg/rules.ts.

-- payslip:run:generate — a run is prepared from approved time: every
-- payslip's member had their month approved in every circle they worked
-- for, and the payslip holds the minutes of all of them. A month still
-- open or only submitted in any one circle holds the run back, and the
-- approval it waits for is ordered, so the time a run reads never
-- changes after. Its payload names every circle whose months it reads,
-- `months`, each `<month>~<circle>`, the end core's guard on the power
-- judges (`003-bound.sql`), so one it leaves out is refused, naming it.
CREATE FUNCTION payslip_timesheet.timed(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN u.member IS NOT NULL
      THEN 'a member''s ' || x.month || coalesce(' in ' || u.circle, '') || ' is ' || coalesce(u.state, 'not logged')
        || ', not approved: the run waits for it. Approve the month''s timesheets first.'
    WHEN m.member IS NOT NULL
      THEN 'a member''s payslip for ' || x.month || ' does not hold the minutes of their approved months. Prepare the run again from its timesheets.'
    WHEN k.circle IS NOT NULL
      THEN 'the run reads the months kept in ' || k.circle || ' and names none there: a run names every circle whose time it reads. Prepare the run again from its timesheets.'
  END
  FROM (SELECT payload ->> 'month' AS month, coalesce(payload -> 'months', '[]') AS months) x
  LEFT JOIN LATERAL (
    SELECT p.member, s.circle, s.state
    FROM payslip.slips p
    LEFT JOIN timesheet.sheet s ON s.member = p.member AND s.month = p.month
    WHERE p.month = x.month AND s.approved IS NULL
    ORDER BY p.member, s.circle
    LIMIT 1
  ) u ON true
  LEFT JOIN LATERAL (
    SELECT p.member
    FROM payslip.slips p
    WHERE p.month = x.month AND p.minutes IS DISTINCT FROM payslip_timesheet.minutes(p.member, p.month)
    ORDER BY p.member
    LIMIT 1
  ) m ON true
  LEFT JOIN LATERAL (
    SELECT s.circle
    FROM payslip.slips p
    JOIN timesheet.periods s ON s.member = p.member AND s.month = p.month
    WHERE p.month = x.month AND NOT (x.months ? (x.month || '~' || s.circle))
    ORDER BY s.circle
    LIMIT 1
  ) k ON true;
END;

INSERT INTO cella.guard (op, fn, owner) VALUES ('payslip:run:generate', 'payslip_timesheet.timed(jsonb)', 'payslip-timesheet');

GRANT USAGE ON SCHEMA payslip_timesheet TO cella_app, cella_guards;
