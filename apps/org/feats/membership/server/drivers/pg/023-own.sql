-- A member withdraws, applies and erases for themselves: each of those
-- ops registers whose record its payload concerns (`circle.lets_own`),
-- so core's guard on its power judges it, a right, or a mandate scoped
-- to its holder, covering only the actor's own membership.

-- membership:member:withdraw, apply and erase: the member the payload's
-- `member` names.
CREATE FUNCTION membership.whose(payload jsonb) RETURNS text
LANGUAGE sql IMMUTABLE
BEGIN ATOMIC
  SELECT whose.payload ->> 'member';
END;

SELECT circle.lets_own(op, 'membership.whose(jsonb)', 'membership')
FROM unnest(ARRAY['membership:member:withdraw', 'membership:member:apply', 'membership:member:erase']) AS op;
