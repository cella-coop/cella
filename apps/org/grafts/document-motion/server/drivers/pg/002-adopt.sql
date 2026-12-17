-- What a motion may decide of documents, registered with the motion
-- feat so its New form offers it: adopting a version, picked from the
-- versions this graft adds to the form (`options`).
SELECT motion.register_carries('adopt', 'Adopt a document version', '[{"name": "version", "label": "Version", "type": "text", "options": "versions"}]', 'document:document:adopt', 'document-motion');

-- motion:motion:propose — each action to adopt names a version, and
-- no two of a motion's name versions of one document.
CREATE FUNCTION document_motion.asks(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT r FROM (
    SELECT CASE
      WHEN v.id IS NULL THEN 'no version ' || coalesce(m.args ->> 'version', 'is named') || ' to adopt'
      WHEN count(*) OVER (PARTITION BY v.document) > 1 THEN m.motion || ' moves to adopt ' || v.document || ' twice'
    END AS r
    FROM motion.actions m
    LEFT JOIN document.versions v ON v.id = m.args ->> 'version'
    WHERE m.motion = payload ->> 'motion' AND m.kind = 'adopt'
  ) x
  WHERE r IS NOT NULL
  LIMIT 1;
END;

INSERT INTO cella.guard (op, fn, owner) VALUES ('motion:motion:propose', 'document_motion.asks(jsonb)', 'document-motion');
