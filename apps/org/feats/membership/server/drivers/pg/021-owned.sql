-- Every membership op on a member that exists judges its power over
-- that member's own circle, read from the member itself, never over
-- a circle its payload names: core's guard on the power reads it
-- (`circle_person.register_owning`), so a payload naming another
-- circle is refused where the actor holds no power over the member's.

-- membership:member:apply, accept, link, withdraw and erase: the
-- owning circle of the member the payload's `member` names.
CREATE FUNCTION membership.owning(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT r.circle FROM membership.member r WHERE r.address = (owning.payload ->> 'member');
END;

SELECT circle_person.register_owning(op, 'membership.owning(jsonb)', 'membership')
FROM unnest(ARRAY['membership:member:apply', 'membership:member:accept', 'membership:member:link', 'membership:member:withdraw', 'membership:member:erase']) AS op;
