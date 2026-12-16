-- What an hour of the coop's time costs it, from a day on, in cents: pay
-- and the employer's contributions over the hours worked. A parameter, as
-- the billable rate is, seeded with the coop's figure; a cost per member,
-- or one read from the pay runs, is not built. In the coop's base until foreign exchange is
-- built, as the billable rate is, so the time it costs sums in one
-- currency.
CREATE TABLE project_timesheet.cost (
  circle text NOT NULL DEFAULT circle.assembly() REFERENCES circle.circle,
  since date PRIMARY KEY,
  currency char(3) NOT NULL DEFAULT cella.base() CONSTRAINT cost_in_base CHECK (currency = cella.base()),
  hourly cella.amount NOT NULL
);
COMMENT ON TABLE project_timesheet.cost IS 'record: what an hour of the coop''s time costs it, from a day on';

-- Each booked entry with, after the billable rate and its minutes, the
-- cost rate in force on its day.
CREATE OR REPLACE VIEW project_timesheet.costed AS
SELECT b.project, e.id AS entry, e.member, e.day, e.minutes / 60.0 AS hours, e.billable,
       (SELECT cella.minor(r.hourly) FROM project_timesheet.rate r WHERE r.since <= e.day ORDER BY r.since DESC LIMIT 1) AS hourly,
       e.minutes,
       (SELECT cella.minor(c.hourly) FROM project_timesheet.cost c WHERE c.since <= e.day ORDER BY c.since DESC LIMIT 1) AS cost
FROM project_timesheet.booking b
JOIN timesheet.logged e ON e.id = b.entry;

-- Each project's time, and now what it cost the coop: every hour, billable
-- or not, at the cost rate, in cents. It sums every entry booked on the
-- project, so it reads timesheet's table as its owner, never `costed` nor
-- timesheet's `timesheet.logged`, which read as their reader wherever they
-- are read from, an owner's view too (tools/joined.mjs).
CREATE OR REPLACE VIEW project_timesheet.burn AS
SELECT project,
       sum(hours)::numeric(8, 2) AS hours,
       coalesce(sum(hours) FILTER (WHERE billable), 0)::numeric(8, 2) AS billable,
       coalesce(cella.round(sum(minutes::numeric * hourly) FILTER (WHERE billable) / 60.0, cella.rounding()), 0) AS spent,
       coalesce(cella.round(sum(minutes::numeric * cost) / 60.0, cella.rounding()), 0) AS cost
FROM (
  SELECT b.project, e.minutes / 60.0 AS hours, e.minutes, e.billable,
         (SELECT cella.minor(r.hourly) FROM project_timesheet.rate r WHERE r.since <= e.day ORDER BY r.since DESC LIMIT 1) AS hourly,
         (SELECT cella.minor(c.hourly) FROM project_timesheet.cost c WHERE c.since <= e.day ORDER BY c.since DESC LIMIT 1) AS cost
  FROM project_timesheet.booking b
  JOIN timesheet.entry e ON e.id = b.entry
) t
GROUP BY project;
COMMENT ON VIEW project_timesheet.burn IS 'audience: shared by project: each project''s time and what it cost, summed over the entries booked on it, which its budget is read against';

-- How far through its span a project is on a day, from 0 on the day it
-- starts to 1 on its due day, once archived or once every milestone is
-- complete; unknown for a live project with no due day.
CREATE FUNCTION project_timesheet.elapsed(started date, due date, archived date, done boolean, day date) RETURNS numeric
LANGUAGE sql IMMUTABLE
RETURN CASE
  WHEN archived IS NOT NULL OR done THEN 1
  WHEN due IS NULL THEN NULL
  WHEN day >= due THEN 1
  WHEN day <= started THEN 0
  ELSE round((day - started)::numeric / greatest(due - started, 1), 4)
END;

-- Each project's budget burn on a day: what its billable time spent, the
-- share of its budget that is, how far through its span it is, and what
-- it will have spent at completion at the pace so far. Its spend is in
-- the coop's base, the rates' only currency, so the budget and its burn
-- are read only for a project budgeted in the base, as `forecasts`
-- reads them: one in another currency has neither, never a share of
-- unlike currencies, until foreign exchange is built.
CREATE FUNCTION project_timesheet.forecast(day date)
RETURNS TABLE (project text, budget bigint, spent bigint, burn numeric, elapsed numeric, forecast bigint)
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT p.id, CASE WHEN p.currency = cella.base() THEN cella.minor(p.budget)::bigint END, coalesce(b.spent, 0)::bigint,
         CASE WHEN p.budget IS NOT NULL AND cella.minor(p.budget) > 0 AND p.currency = cella.base() THEN round(100.0 * coalesce(b.spent, 0) / cella.minor(p.budget), 1) END,
         x.elapsed,
         CASE WHEN x.elapsed > 0 THEN cella.round(coalesce(b.spent, 0) / x.elapsed, cella.rounding()) END
  FROM project.portfolio p
  JOIN project.progress g ON g.id = p.id
  LEFT JOIN project_timesheet.burn b ON b.project = p.id
  CROSS JOIN LATERAL (
    SELECT project_timesheet.elapsed(p.started, p.due, p.archived, g.milestones > 0 AND g.completed = g.milestones, forecast.day) AS elapsed
  ) x;
END;

GRANT SELECT ON project_timesheet.cost TO cella_app, cella_guards;
