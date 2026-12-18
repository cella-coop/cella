-- The timesheet feat's analytical contract: each month's time in minutes,
-- summed over every entry. An entry is its member's, so no row is one
-- member's time.
CREATE VIEW timesheet.months AS
SELECT to_char(e.day, 'YYYY-MM') AS month, count(*)::bigint AS entries,
       count(DISTINCT e.member)::bigint AS members,
       coalesce(sum(e.minutes), 0)::bigint AS minutes,
       coalesce(sum(e.minutes) FILTER (WHERE e.billable), 0)::bigint AS billable
FROM timesheet.entry e
GROUP BY to_char(e.day, 'YYYY-MM');
COMMENT ON VIEW timesheet.months IS 'audience: shared by month';

-- Each person's time in each month, all of it and the billable, which the
-- port reads to withhold a month too few people or one or two of them
-- make on either, and no report reads.
CREATE VIEW timesheet.months_contributions AS
SELECT to_char(e.day, 'YYYY-MM') AS month, e.member AS person, e.circle,
       coalesce(sum(e.minutes), 0)::bigint AS minutes,
       coalesce(sum(e.minutes) FILTER (WHERE e.billable), 0)::bigint AS billable
FROM timesheet.entry e
GROUP BY to_char(e.day, 'YYYY-MM'), e.member, e.circle;
COMMENT ON VIEW timesheet.months_contributions IS 'audience: contributions to timesheet.months, read by timesheet; floor 5 contributors, largest 50%, two 80%';
COMMENT ON COLUMN timesheet.months_contributions.person IS 'personal: whose time it is, which only the port reads';
