-- The power each timesheet write needs; core's guard on every power
-- checks that the actor holds it, over the member a log and a submission
-- register (`011-own.sql`), so a right covers the member's own time
-- alone; a correction is the member's own by `timesheet.corrects`, and
-- approving is never one's own, by `timesheet.approves`.
INSERT INTO cella.power (op, power, amount, owner) VALUES
  ('timesheet:entry:log', 'log-time', NULL, 'timesheet'),
  ('timesheet:period:submit', 'log-time', NULL, 'timesheet'),
  ('timesheet:period:approve', 'approve-time', NULL, 'timesheet');
