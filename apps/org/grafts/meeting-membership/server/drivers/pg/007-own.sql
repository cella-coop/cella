-- A member marks their own attendance: the op registers whose record its
-- payload concerns (`circle.lets_own`), so core's guard on
-- mark-attendance judges it, a right, or a mandate scoped to its holder,
-- covering only the actor's own mark. Recording another's is the
-- minutes' keeper's, `meeting-membership:attendance:record`, which
-- registers none.

-- meeting-membership:attendance:mark: the member the payload's `member`
-- names.
CREATE FUNCTION meeting_membership.whose(payload jsonb) RETURNS text
LANGUAGE sql IMMUTABLE
BEGIN ATOMIC
  SELECT whose.payload ->> 'member';
END;

SELECT circle.lets_own('meeting-membership:attendance:mark', 'meeting_membership.whose(jsonb)', 'meeting-membership');
