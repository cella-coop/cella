-- motion:motion:propose, and every write that puts a motion — each
-- option linking a document names a version there, of the document its
-- Ref names, hashing as the option names it: the members weigh that
-- content, as an action to adopt is judged as it is carried out
-- (`document_motion.adopts`). Registered by motion.register_ask_guard,
-- so a motion put by any write is judged alike. The first found
-- refuses.
CREATE FUNCTION document_motion.options(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN v.id IS NULL THEN 'no version ' || o.version || ' of ' || substr(o.link, 11) || ' to link from option ' || o.n || ' of ' || o.motion
      || '. Link a version of the document the option names.'
    ELSE o.version || ' does not hash as option ' || o.n || ' of ' || o.motion || ' names it. Link the version the option was written on.'
  END
  FROM motion.options o
  LEFT JOIN document.versions v ON v.id = o.version AND 'documents/' || v.document = o.link
  WHERE o.motion = payload ->> 'motion' AND o.link LIKE 'documents/%'
    AND (v.id IS NULL OR encode(v.hash, 'hex') IS DISTINCT FROM o.hash)
  ORDER BY o.n
  LIMIT 1;
END;

SELECT motion.register_ask_guard('document_motion.options(jsonb)', 'document-motion');

