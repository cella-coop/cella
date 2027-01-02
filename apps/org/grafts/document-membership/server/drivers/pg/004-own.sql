-- A member marks their own reading: the op registers whose record its
-- payload concerns (`circle.lets_own`), so core's guard on mark-read
-- judges it, a right, or a mandate scoped to its holder, covering only
-- the actor's own reading.

-- document-membership:version:read: the member the payload's `member`
-- names.
CREATE FUNCTION document_membership.whose(payload jsonb) RETURNS text
LANGUAGE sql IMMUTABLE
BEGIN ATOMIC
  SELECT whose.payload ->> 'member';
END;

SELECT circle.lets_own('document-membership:version:read', 'document_membership.whose(jsonb)', 'document-membership');
