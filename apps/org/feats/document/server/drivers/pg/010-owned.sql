-- Every document op on a document or a version that exists judges its
-- power over that record's own circle, read from the record itself,
-- never over a circle its payload names: core's guard on the power
-- reads it (`circle_person.register_owning`), so a payload naming
-- another circle is refused where the actor holds no power over
-- the record's.

-- document:document:edit and version: the owning circle of the
-- document the payload's `document` names.
CREATE FUNCTION document.owning(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT r.circle FROM document.document r WHERE r.id = (owning.payload ->> 'document');
END;

SELECT circle_person.register_owning(op, 'document.owning(jsonb)', 'document')
FROM unnest(ARRAY['document:document:edit', 'document:document:version']) AS op;

-- document:document:comment: the owning circle of the version the
-- payload's `version` names.
CREATE FUNCTION document.owning_version(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT r.circle FROM document.version r WHERE r.id = (owning_version.payload ->> 'version');
END;

SELECT circle_person.register_owning('document:document:comment', 'document.owning_version(jsonb)', 'document');
