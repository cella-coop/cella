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

-- Each entry's time, by its day and whether it is billable: the grain
-- the grafts that know what an entry was for sum into their own
-- contracts, as project-timesheet sums it by project. An entry is its
-- member's, so the view is counted, each cell one entry and its one
-- contributor: a cell reads only to whoever's powers read the entry, or
-- where open books shares one person's time, which no floor above one
-- does.
CREATE VIEW timesheet.entries AS
SELECT e.id, e.day, e.billable, coalesce(sum(e.minutes), 0)::bigint AS minutes
FROM timesheet.entry e
GROUP BY e.id, e.day, e.billable;
COMMENT ON VIEW timesheet.entries IS 'audience: shared by id, day, billable';

-- Each entry's time by whose it is, which the port reads to withhold an
-- entry from a reader whose powers do not read it, and which a graft's
-- contributions read for each person's part of what it sums of the
-- entries, as no report does.
CREATE VIEW timesheet.entries_contributions AS
SELECT e.id, e.day, e.billable, e.member AS person, e.circle,
       coalesce(sum(e.minutes), 0)::bigint AS minutes
FROM timesheet.entry e
GROUP BY e.id, e.day, e.billable, e.member, e.circle;
COMMENT ON VIEW timesheet.entries_contributions IS 'audience: contributions to timesheet.entries, read by timesheet; floor 5 contributors, largest 50%, two 80%';
COMMENT ON COLUMN timesheet.entries_contributions.person IS 'personal: whose time it is, which only the port reads';
