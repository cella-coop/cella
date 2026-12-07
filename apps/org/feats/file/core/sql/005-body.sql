-- file.file's body: its free-form content, a Loro snapshot of core
-- body's blocks, set by each save an editor's browser signs, and always
-- one with a canonical form. Saving it needs `discuss` in its circle,
-- which every seat there holds, and that the saver reads the record.
ALTER TABLE file.file ADD COLUMN body bytea CHECK (body IS NULL OR cella.document_canonical(body) IS NOT NULL);

GRANT UPDATE (body) ON file.file TO cella_app;

-- A body's save updates its file, one of the rows the policy `reads`
-- shows: in a write's transaction every file, whose guards judge the
-- saver by the same terms as `reads`.
CREATE POLICY changes ON file.file FOR UPDATE TO cella_app
  USING ((class = 'none' AND circle = ANY ((SELECT circle.reads('{file}'))::text[])) OR (SELECT cella.sees('file')) OR cella.reader() IN (subject, uploader) OR cella.reaches('file', class));

INSERT INTO cella.power (op, power, amount, owner) VALUES
  ('file:body:save', 'discuss', NULL, 'file');

-- file:body:save: the owning circle of the file the save names, read from the
-- file itself, never from the save's payload: circle-person's guard
-- judges the saver's power over it, and the guard below each
-- contributor's `discuss`.
CREATE FUNCTION file.owning(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT r.circle FROM file.file r WHERE r.id = (owning.payload ->> 'file');
END;

SELECT circle_person.register_owning('file:body:save', 'file.owning(jsonb)', 'file');

-- file:body:save: every person its entry names as a contributor since the last
-- save holds `discuss` in the record's circle on the verdict date, as
-- core body's session asks of each at every update. Refused, it counts
-- those who do not, never who, and what would let them. A save naming no record there is
-- has no owning circle, so this guard yields no reason on it:
-- circle-person's `empowered` refuses it as concerning no record.
CREATE FUNCTION file.contributed(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT 'a body''s save names ' || count(*) || CASE count(*) WHEN 1 THEN ' contributor who holds' ELSE ' contributors who hold' END || ' no discuss in ' || file.owning(contributed.payload)
      || ': a mandate granting it there, or saving without their edits, would allow it'
  FROM jsonb_array_elements_text(coalesce(contributed.payload -> 'contributors', '[]')) c
  WHERE NOT circle_person.may(c, 'discuss', NULL, file.owning(contributed.payload), cella.verdict_date())
  HAVING count(*) > 0;
END;

INSERT INTO cella.guard (op, fn, owner) VALUES ('file:body:save', 'file.contributed(jsonb)', 'file');

-- file:body:save: the save's snapshot holds the body it replaces. Its `base`,
-- the hash of the saved body the browser merged, empty for none, is
-- `replaced`, the `encode(sha256(body), 'hex')` of the body the record
-- held, which the handler read under the row's lock in the save's own
-- transaction. Refused, it names both and what would let it.
CREATE FUNCTION file.based(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT 'a body''s save merged the body hashed ' || coalesce(nullif(based.payload ->> 'base', ''), 'none')
      || ', but the record held the one hashed ' || coalesce(nullif(based.payload ->> 'replaced', ''), 'none')
      || '; merging the saved body into the snapshot and saving again would allow it'
  WHERE coalesce(based.payload ->> 'base', '') <> coalesce(based.payload ->> 'replaced', '');
END;

INSERT INTO cella.guard (op, fn, owner) VALUES ('file:body:save', 'file.based(jsonb)', 'file');

-- file:body:save: the saver reads the file, by the terms its row-level
-- policy reads it by, but for the whole state a write's transaction
-- sees, so that `discuss` in its circle alone saves no body its holder
-- cannot read: a file of no class by whoever reads its circle; any
-- other by its subject, its uploader, or a power that reads its class.
-- A write's transaction reads as its actor. Refused, it names the
-- circle and what would let them.
CREATE FUNCTION file.legible(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT 'a body''s save is by someone who does not read this file of ' || r.circle
      || '; a mandate there that reads it would allow it'
  FROM file.file r
  WHERE r.id = (legible.payload ->> 'file')
    AND ((r.class = 'none' AND r.circle = ANY ((SELECT circle.reads('{file}'))::text[])) OR cella.reader() = r.subject OR cella.reader() = r.uploader OR cella.reaches('file', r.class)) IS NOT TRUE;
END;

INSERT INTO cella.guard (op, fn, owner) VALUES ('file:body:save', 'file.legible(jsonb)', 'file');

-- file:body:save: the body set to the snapshot its entry carries, in hex,
-- or null where its body is personal and the entry keeps its commitment
-- (`cella.body_folded`).
CREATE FUNCTION file.fold_body_save(entry jsonb) RETURNS void
LANGUAGE sql
BEGIN ATOMIC
  UPDATE file.file SET body = cella.body_folded('file.file', 'id', fold_body_save.entry -> 'payload' ->> 'file', (fold_body_save.entry ->> 'n')::bigint, fold_body_save.entry -> 'payload' -> 'snapshot')
  WHERE id = (fold_body_save.entry -> 'payload' ->> 'file');
END;

SELECT cella.lets_fold('file:body:save', 1, 'file.fold_body_save(jsonb)', 'file');
