-- Every op of this graft's on a version that exists judges its power
-- over that version's own circle, read from the version itself, never
-- over a circle its payload names: core's guard on the power reads
-- it (`circle_person.register_owning`), so a payload naming another
-- circle is refused where the actor holds no power over the version's.

-- document-membership:version:read: the owning circle of the version
-- the payload's `version` names, as the end it binds is read, by
-- `document_membership.owning(id)`.
CREATE FUNCTION document_membership.owning_version(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT document_membership.owning(owning_version.payload ->> 'version');
END;

SELECT circle_person.register_owning(op, 'document_membership.owning_version(jsonb)', 'document-membership')
FROM unnest(ARRAY['document-membership:version:read']) AS op;
