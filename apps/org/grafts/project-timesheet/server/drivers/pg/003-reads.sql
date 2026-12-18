-- Each booked entry reads as its time does; a project's burn, the sum of
-- its time at the coop's rates, is its analytical contract's, read
-- through the port (analytics.sql).
ALTER VIEW project_timesheet.costed SET (security_invoker = true);
