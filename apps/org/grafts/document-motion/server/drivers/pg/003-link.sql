-- The document a link in a motion's message names: a document by its
-- id, or the document of a version by the version's.
CREATE FUNCTION document_motion.linked(ref text) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT coalesce(
    (SELECT d.id FROM document.written d WHERE d.id = lower(ref)),
    (SELECT v.document FROM document.versions v WHERE v.id = lower(ref))
  );
END;

-- motion:message:post — each link the message gives names a document or
-- one of its versions.
CREATE FUNCTION document_motion.links(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT '[[' || l.ref || ']] names no document'
  FROM jsonb_array_elements_text(coalesce(payload -> 'links', '[]')) AS l(ref)
  WHERE document_motion.linked(l.ref) IS NULL
  LIMIT 1;
END;

INSERT INTO cella.guard (op, fn, owner) VALUES ('motion:message:post', 'document_motion.links(jsonb)', 'document-motion');

-- links reads the document each link names, so the op binds the document
-- too (architecture/grafts.md, "Permission propagation"): each link the
-- payload's `links` names, the circle of the document it names, or of the
-- version's document, read through document's published queries, never
-- its tables, null where there is none, asked edit-document, the power
-- document names over its records. circle-person's guard judges discuss
-- over the motion's circle first, then edit-document over each linked
-- document's in the payload's order.
CREATE FUNCTION document_motion.bound(ref text) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT coalesce(
    (SELECT d.circle FROM document.written d WHERE d.id = lower(ref)),
    (SELECT v.circle FROM document.versions v WHERE v.id = lower(ref))
  );
END;

SELECT circle_person.register_binding('motion:message:post', 'links', 'document_motion.bound(text)', 'edit-document', 'document-motion');
