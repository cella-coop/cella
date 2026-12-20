CREATE SCHEMA document_motion;

-- What a motion asks to adopt: a document's content, named by its
-- canonical hash (the BLAKE3 of the version's canonical JSON), and the
-- version the proposer read it in. One row an action of the `adopt` kind
-- that names a version. Writes stay home: the action is the motion
-- feat's row, which this graft reads rather than copying it, and a
-- version never changes, so the hash the database gave it is the content
-- the members consent to, read as the action names it. That the action
-- names a version is `asks`, the guard on the proposal. The graft keeps
-- no table of it, so it holds no circle of its own: it reads as its
-- reader, where the action and the version both read.
CREATE VIEW document_motion.adoption WITH (security_invoker = true) AS
SELECT m.motion, v.document, v.id AS version, v.hash
FROM motion.actions m
JOIN document.versions v ON v.id = m.args ->> 'version'
WHERE m.kind = 'adopt';

-- Each guard's WHENs, in this file and those after it, are
-- document-motion's rules, shared/models/rules.ts, compiled by its
-- driver, but those it marks sqlOnly; _tests/conformance.test.ts
-- holds them equal.

-- document:document:adopt — the cited motion asks to adopt this
-- document, and the version adopted hashes as the motion names it: the
-- members voted on that content, whichever version holds it. That it
-- closed and passed on its roll is the motion feat's guard, motion.carried,
-- attached through motion.cites; that the version is the document's
-- and its base has not moved, the document feat's.
CREATE FUNCTION document_motion.adopts(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN d.id IS NULL THEN 'no motion ' || coalesce(p.motion::text, 'none') || '. Cite a motion the coop holds.'
    WHEN a.motion IS NULL THEN coalesce(d.id::text, 'none') || ' does not adopt ' || coalesce(p.document::text, 'none') || '. Cite the motion that asks to adopt it.'
    WHEN v.id IS NULL THEN coalesce(p.document::text, 'none') || ' has no version ' || coalesce(p.version::text, 'none') || '. Name a version of the document.'
    WHEN v.hash <> a.hash
      THEN coalesce(v.id::text, 'none') || ' does not hash as ' || coalesce(d.id::text, 'none') || ' names it. Adopt a version holding the content the members voted on.'
  END
  FROM (SELECT payload ->> 'motion' AS motion, payload ->> 'document' AS document, payload ->> 'version' AS version) p
  LEFT JOIN motion.docket d ON d.id = p.motion
  LEFT JOIN document_motion.adoption a ON a.motion = d.id AND a.document = p.document
  LEFT JOIN document.versions v ON v.id = p.version AND v.document = p.document;
END;

INSERT INTO cella.guard (op, fn, owner) VALUES ('document:document:adopt', 'document_motion.adopts(jsonb)', 'document-motion');
SELECT motion.register_cite('document:document:adopt', 'adopt-document', 'document-motion');

GRANT USAGE ON SCHEMA document_motion TO cella_app, cella_guards;
GRANT SELECT ON document_motion.adoption TO cella_app, cella_guards;
