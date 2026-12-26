-- Whose record each of expense's ops on a claim concerns: a capture makes
-- its expense, its claimant the actor, and a submission or an update
-- names only its expense, which expense's guard holds to its claimant,
-- so each registers its record as its actor's own (`circle.lets_actor_own`),
-- as tools/whose.mjs lists it, and core's guard on its power judges a
-- mandate scoped holder as the actor's.
SELECT circle.lets_actor_own(op, 'expense')
FROM unnest(ARRAY['expense:expense:capture', 'expense:expense:submit', 'expense:expense:update']) AS op;
