-- The timesheet feat's published queries (architecture/package.md, "Queries in
-- SQL"): each entry and each period as their reader reads them, under the
-- tables' own row-level policies, beside `timesheet.sheet`, which reads
-- as its reader too; a graft joining the timesheet feat reads it through
-- them, never its tables, and a guard, run as cella_guards, reads the
-- whole through them (architecture/grafts.md, "Permission propagation"). An
-- entry's note is its member's work record, which no graft reads.
CREATE VIEW timesheet.logged WITH (security_invoker = true) AS
SELECT e.circle, e.id, e.member, e.day, e.minutes, e.billable
FROM timesheet.entry e;

COMMENT ON VIEW timesheet.logged IS 'query: each entry, its member, day and minutes, and whether it is billable';

CREATE VIEW timesheet.periods WITH (security_invoker = true) AS
SELECT p.circle, p.member, p.month, p.submitted, p.approved
FROM timesheet.period p;

COMMENT ON VIEW timesheet.periods IS 'query: each member''s month in a circle, and the days it was submitted and approved';

GRANT SELECT ON timesheet.logged, timesheet.periods TO cella_app, cella_guards;
