-- report:report:save names only its report, which report's guard holds
-- to its author, so it registers its record as its actor's own
-- (`circle.lets_actor_own`), as tools/whose.mjs lists it.
SELECT circle.lets_actor_own('report:report:save', 'report');
