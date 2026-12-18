-- The project-timesheet graft's analytical contract: each project's time by
-- month in minutes, summed over every member, with what its billable time
-- spent at the billing rate and what all of it cost at the cost rate, in
-- exact cents, which a report rounds once over the months it sums; and
-- both rates by the day they apply from. An entry is its member's, so no
-- row is one member's time. Each reads as its owner, so it reads project's
-- and timesheet's analytical contracts, `project.projects`,
-- `project.milestones` and `timesheet.entries`, and its contributions
-- timesheet's, `timesheet.entries_contributions`, never their published
-- queries nor their tables.
CREATE VIEW project_timesheet.months AS
SELECT b.project, to_char(e.day, 'YYYY-MM') AS month,
       coalesce(sum(e.minutes), 0)::bigint AS minutes,
       coalesce(sum(e.minutes) FILTER (WHERE e.billable), 0)::bigint AS billable,
       coalesce(sum(e.minutes * r.hourly / 60.0) FILTER (WHERE e.billable), 0) AS spent,
       coalesce(sum(e.minutes * c.hourly / 60.0), 0) AS cost
FROM project_timesheet.booking b
JOIN timesheet.entries e ON e.id = b.entry
LEFT JOIN LATERAL (SELECT cella.minor(x.hourly) AS hourly FROM project_timesheet.rate x WHERE x.since <= e.day ORDER BY x.since DESC LIMIT 1) r ON true
LEFT JOIN LATERAL (SELECT cella.minor(x.hourly) AS hourly FROM project_timesheet.cost x WHERE x.since <= e.day ORDER BY x.since DESC LIMIT 1) c ON true
GROUP BY b.project, to_char(e.day, 'YYYY-MM');
COMMENT ON VIEW project_timesheet.months IS 'audience: shared by project, month';

CREATE VIEW project_timesheet.rates AS
SELECT r.since, cella.minor(r.hourly) AS hourly, r.circle
FROM project_timesheet.rate r;
COMMENT ON VIEW project_timesheet.rates IS 'audience: scoped by circle';

CREATE VIEW project_timesheet.costs AS
SELECT c.since, cella.minor(c.hourly) AS hourly, c.circle
FROM project_timesheet.cost c;
COMMENT ON VIEW project_timesheet.costs IS 'audience: scoped by circle';

-- Each project's burn on the scope's day, as `forecast` reads it: what its
-- billable time spent at the billing rate and all its time cost at the
-- cost rate, in cents; the share of its budget spent; how far through its
-- span it is; and its spend at completion at the pace so far. Its
-- spend and cost are in the coop's base, the rates' only currency, so its
-- budget and its burn are read only for a project budgeted in the base:
-- one in another currency has neither, never a share of unlike
-- currencies, until foreign exchange is built. A project's own columns
-- are read by `any_value`, one value per project: Postgres sees no key
-- through `project.projects`, a view.
CREATE VIEW project_timesheet.forecasts AS
SELECT p.id AS project, cella.verdict_date() AS day, CASE WHEN any_value(p.currency) = cella.base() THEN any_value(p.budget) END AS budget,
       coalesce(cella.round(sum(t.minutes::numeric * t.hourly) FILTER (WHERE t.billable) / 60.0, cella.rounding()), 0)::bigint AS spent,
       coalesce(cella.round(sum(t.minutes::numeric * t.cost) / 60.0, cella.rounding()), 0) AS cost,
       CASE WHEN any_value(p.budget) > 0 AND any_value(p.currency) = cella.base()
            THEN round(100.0 * coalesce(cella.round(sum(t.minutes::numeric * t.hourly) FILTER (WHERE t.billable) / 60.0, cella.rounding()), 0) / any_value(p.budget), 1) END AS burn,
       project_timesheet.elapsed(any_value(p.started), any_value(p.due), any_value(p.archived), bool_and(g.milestones > 0 AND g.completed = g.milestones), cella.verdict_date()) AS elapsed,
       CASE WHEN project_timesheet.elapsed(any_value(p.started), any_value(p.due), any_value(p.archived), bool_and(g.milestones > 0 AND g.completed = g.milestones), cella.verdict_date()) > 0
            THEN cella.round(coalesce(cella.round(sum(t.minutes::numeric * t.hourly) FILTER (WHERE t.billable) / 60.0, cella.rounding()), 0)
                       / project_timesheet.elapsed(any_value(p.started), any_value(p.due), any_value(p.archived), bool_and(g.milestones > 0 AND g.completed = g.milestones), cella.verdict_date()), cella.rounding()) END AS forecast
FROM project.projects p
CROSS JOIN LATERAL (
  SELECT count(*) AS milestones, count(*) FILTER (WHERE m.completed IS NOT NULL) AS completed
  FROM project.milestones m WHERE m.project = p.id
) g
LEFT JOIN (
  SELECT b.project, e.minutes / 60.0 AS hours, e.minutes, e.billable, r.hourly, c.hourly AS cost
  FROM project_timesheet.booking b
  JOIN timesheet.entries e ON e.id = b.entry
  LEFT JOIN LATERAL (SELECT cella.minor(x.hourly) AS hourly FROM project_timesheet.rate x WHERE x.since <= e.day ORDER BY x.since DESC LIMIT 1) r ON true
  LEFT JOIN LATERAL (SELECT cella.minor(x.hourly) AS hourly FROM project_timesheet.cost x WHERE x.since <= e.day ORDER BY x.since DESC LIMIT 1) c ON true
) t ON t.project = p.id
GROUP BY p.id;
COMMENT ON VIEW project_timesheet.forecasts IS 'audience: shared by project';

-- Each person's time on each project, by month and over its life, which
-- the port reads to withhold a cell too few people or one or two of them
-- make, and no report reads.
CREATE VIEW project_timesheet.months_contributions AS
SELECT b.project, to_char(e.day, 'YYYY-MM') AS month, e.person, e.circle,
       coalesce(sum(e.minutes), 0)::bigint AS minutes,
       coalesce(sum(e.minutes) FILTER (WHERE e.billable), 0)::bigint AS billable,
       coalesce(sum(e.minutes * r.hourly / 60.0) FILTER (WHERE e.billable), 0) AS spent,
       coalesce(sum(e.minutes * c.hourly / 60.0), 0) AS cost
FROM project_timesheet.booking b
JOIN timesheet.entries_contributions e ON e.id = b.entry
LEFT JOIN LATERAL (SELECT cella.minor(x.hourly) AS hourly FROM project_timesheet.rate x WHERE x.since <= e.day ORDER BY x.since DESC LIMIT 1) r ON true
LEFT JOIN LATERAL (SELECT cella.minor(x.hourly) AS hourly FROM project_timesheet.cost x WHERE x.since <= e.day ORDER BY x.since DESC LIMIT 1) c ON true
GROUP BY b.project, to_char(e.day, 'YYYY-MM'), e.person, e.circle;
COMMENT ON VIEW project_timesheet.months_contributions IS 'audience: contributions to project_timesheet.months, read by timesheet; floor 5 contributors, largest 50%, two 80%; drawing on timesheet.months_contributions';
COMMENT ON COLUMN project_timesheet.months_contributions.person IS 'personal: whose time it is, which only the port reads';

-- A forecast's burn and spend at completion are computed from its spent,
-- so they are withheld with its row and have no part of their own.
CREATE VIEW project_timesheet.forecasts_contributions AS
SELECT b.project, e.person, e.circle,
       coalesce(sum(e.minutes * r.hourly / 60.0) FILTER (WHERE e.billable), 0) AS spent,
       coalesce(sum(e.minutes * c.hourly / 60.0), 0) AS cost
FROM project_timesheet.booking b
JOIN timesheet.entries_contributions e ON e.id = b.entry
LEFT JOIN LATERAL (SELECT cella.minor(x.hourly) AS hourly FROM project_timesheet.rate x WHERE x.since <= e.day ORDER BY x.since DESC LIMIT 1) r ON true
LEFT JOIN LATERAL (SELECT cella.minor(x.hourly) AS hourly FROM project_timesheet.cost x WHERE x.since <= e.day ORDER BY x.since DESC LIMIT 1) c ON true
GROUP BY b.project, e.person, e.circle;
COMMENT ON VIEW project_timesheet.forecasts_contributions IS 'audience: contributions to project_timesheet.forecasts, read by timesheet; floor 5 contributors, largest 50%, two 80%; drawing on timesheet.months_contributions';
COMMENT ON COLUMN project_timesheet.forecasts_contributions.person IS 'personal: whose time it is, which only the port reads';

-- Each project's time over its life: its hours and billable hours, what
-- its billable time spent at the billing rate and what all of it cost at
-- the cost rate, each summed by minutes before it is divided into hours
-- and rounded to the minor unit by the coop's rounding mode, which a
-- project's page reads through the port as its reader. Every project has
-- a row, one no one has logged time on a row of no figure, which is no
-- one's and reads, so a project the page finds no row of is withheld.
CREATE VIEW project_timesheet.burn AS
SELECT p.id AS project,
       (coalesce(sum(t.minutes), 0) / 60.0)::numeric(10, 2) AS hours,
       (coalesce(sum(t.minutes) FILTER (WHERE t.billable), 0) / 60.0)::numeric(10, 2) AS billable_hours,
       coalesce(cella.round(sum(t.minutes::numeric * t.hourly) FILTER (WHERE t.billable) / 60.0, cella.rounding()), 0)::bigint AS spent,
       coalesce(cella.round(sum(t.minutes::numeric * t.cost) / 60.0, cella.rounding()), 0)::bigint AS cost
FROM project.projects p
LEFT JOIN (
  SELECT b.project, e.minutes, e.billable, r.hourly, c.hourly AS cost
  FROM project_timesheet.booking b
  JOIN timesheet.entries e ON e.id = b.entry
  LEFT JOIN LATERAL (SELECT cella.minor(x.hourly) AS hourly FROM project_timesheet.rate x WHERE x.since <= e.day ORDER BY x.since DESC LIMIT 1) r ON true
  LEFT JOIN LATERAL (SELECT cella.minor(x.hourly) AS hourly FROM project_timesheet.cost x WHERE x.since <= e.day ORDER BY x.since DESC LIMIT 1) c ON true
) t ON t.project = p.id
GROUP BY p.id;
COMMENT ON VIEW project_timesheet.burn IS 'audience: shared by project';

-- Each person's time on each project over its life, which the port reads
-- to withhold a project's burn from a reader who could not read every
-- entry in it, where too few people or one or two of them make it, and
-- no report reads.
CREATE VIEW project_timesheet.burn_contributions AS
SELECT b.project, e.person, e.circle,
       coalesce(sum(e.minutes), 0) / 60.0 AS hours,
       coalesce(sum(e.minutes) FILTER (WHERE e.billable), 0) / 60.0 AS billable_hours,
       coalesce(sum(e.minutes * r.hourly / 60.0) FILTER (WHERE e.billable), 0) AS spent,
       coalesce(sum(e.minutes * c.hourly / 60.0), 0) AS cost
FROM project_timesheet.booking b
JOIN timesheet.entries_contributions e ON e.id = b.entry
LEFT JOIN LATERAL (SELECT cella.minor(x.hourly) AS hourly FROM project_timesheet.rate x WHERE x.since <= e.day ORDER BY x.since DESC LIMIT 1) r ON true
LEFT JOIN LATERAL (SELECT cella.minor(x.hourly) AS hourly FROM project_timesheet.cost x WHERE x.since <= e.day ORDER BY x.since DESC LIMIT 1) c ON true
GROUP BY b.project, e.person, e.circle;
COMMENT ON VIEW project_timesheet.burn_contributions IS 'audience: contributions to project_timesheet.burn, read by timesheet; floor 5 contributors, largest 50%, two 80%; drawing on timesheet.months_contributions';
COMMENT ON COLUMN project_timesheet.burn_contributions.person IS 'personal: whose time it is, which only the port reads';

-- Amounts held to the coop's base until foreign exchange is built, which
-- a report may sum with no currency beside them.
COMMENT ON COLUMN project_timesheet.burn.spent IS 'money: base';
COMMENT ON COLUMN project_timesheet.burn.cost IS 'money: base';
COMMENT ON COLUMN project_timesheet.months.spent IS 'money: base';
COMMENT ON COLUMN project_timesheet.months.cost IS 'money: base';
COMMENT ON COLUMN project_timesheet.forecasts.budget IS 'money: base';
COMMENT ON COLUMN project_timesheet.forecasts.spent IS 'money: base';
COMMENT ON COLUMN project_timesheet.forecasts.cost IS 'money: base';
COMMENT ON COLUMN project_timesheet.forecasts.forecast IS 'money: base';
COMMENT ON COLUMN project_timesheet.rates.hourly IS 'money: base';
COMMENT ON COLUMN project_timesheet.costs.hourly IS 'money: base';
