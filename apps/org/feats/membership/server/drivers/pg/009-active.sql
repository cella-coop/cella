-- Whether a person held an active membership on a day: admitted on or
-- before it, not yet gone, and not inside a suspension, which runs from
-- the day it was made until the day it was lifted, or for good if it never
-- was. What the grafts that ask "is this one an active member" read,
-- rather than the status, so a past day reads the same whatever moved
-- after it. The record keeps the latest suspension's days alone, so a
-- day inside an earlier one, since lifted, reads as active.
CREATE FUNCTION membership.active(person text, day date) RETURNS boolean
LANGUAGE sql STABLE
RETURN EXISTS (
  SELECT FROM membership.member m
  WHERE m.address = active.person
    AND (m.since IS NULL OR m.since <= active.day)
    AND CASE m.status
      WHEN 'active' THEN NOT coalesce(m.suspended <= active.day AND m.reinstated > active.day, false)
      WHEN 'suspended' THEN m.suspended > active.day
      WHEN 'exited' THEN m.exited > active.day
        AND NOT coalesce(m.suspended <= active.day AND (m.reinstated IS NULL OR m.reinstated > active.day), false)
      ELSE false
    END
);

-- Every member's right is held by the active members, as core's person
-- asks of each right.
SELECT person.register_right('member', 'membership.active(text, date)', 'membership');

-- What the grafts joining membership call, published as its queries
-- (architecture/package.md, "Queries in SQL").
COMMENT ON FUNCTION membership.active(text, date) IS 'query: whether a person is an active member on a day';
