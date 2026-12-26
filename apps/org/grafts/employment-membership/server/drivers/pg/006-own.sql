-- A worker opens their own candidacy: the op registers whose record its
-- payload concerns (`circle.lets_own`), so core's guard on
-- apply-membership judges it, a right, or a mandate scoped to its
-- holder, covering only the actor's own candidacy.

-- employment-membership:candidacy:open: the worker the payload's
-- `worker` names.
CREATE FUNCTION employment_membership.whose(payload jsonb) RETURNS text
LANGUAGE sql IMMUTABLE
BEGIN ATOMIC
  SELECT whose.payload ->> 'worker';
END;

SELECT circle.lets_own('employment-membership:candidacy:open', 'employment_membership.whose(jsonb)', 'employment-membership');
