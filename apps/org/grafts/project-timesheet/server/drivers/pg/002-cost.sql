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

GRANT SELECT ON project_timesheet.cost TO cella_app, cella_guards;
