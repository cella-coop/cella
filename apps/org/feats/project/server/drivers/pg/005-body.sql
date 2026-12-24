-- project's body: its free-form content, a Loro snapshot of core body's
-- blocks, set by each save an editor's browser signs, and always one with
-- a canonical form. Saving it needs `discuss` in its circle, which every
-- seat there holds. Written by `cella scaffold body project`.
ALTER TABLE project.project ADD COLUMN body bytea CHECK (body IS NULL OR cella.document_canonical(body) IS NOT NULL);

GRANT UPDATE (body) ON project.project TO cella_app;

INSERT INTO cella.power (op, power, amount, owner) VALUES
  ('project:body:save', 'discuss', NULL, 'project');

-- project:body:save: the owning circle of the project the save names, read from the
-- project itself, never from the save's payload: circle-person's guard
-- judges the saver's power over it, and the guard below each
-- contributor's `discuss`.
CREATE FUNCTION project.owning(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT r.circle FROM project.project r WHERE r.id = (owning.payload ->> 'project');
END;

SELECT circle_person.register_owning('project:body:save', 'project.owning(jsonb)', 'project');

-- project:body:save: every person its entry names as a contributor since the
-- last save holds `discuss` in the project's circle on the verdict date, as
-- core body's session asks of each at every update; the saver's own power
-- is circle-person's guard's, over the project's own circle. Refused,
-- it counts those who do not, never who, and what would let them. A save naming no record there is
-- has no owning circle, so this guard yields no reason on it:
-- circle-person's `empowered` refuses it as concerning no record.
CREATE FUNCTION project.contributed(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT 'a body''s save names ' || count(*) || CASE count(*) WHEN 1 THEN ' contributor who holds' ELSE ' contributors who hold' END || ' no discuss in ' || project.owning(contributed.payload)
      || ': a mandate granting it there, or saving without their edits, would allow it'
  FROM jsonb_array_elements_text(coalesce(contributed.payload -> 'contributors', '[]')) c
  WHERE NOT circle_person.may(c, 'discuss', NULL, project.owning(contributed.payload), cella.verdict_date())
  HAVING count(*) > 0;
END;

INSERT INTO cella.guard (op, fn, owner) VALUES ('project:body:save', 'project.contributed(jsonb)', 'project');

-- project:body:save: the save's snapshot holds the body it replaces. Its
-- `base`, the hash of the saved body the browser merged, empty for none,
-- is `replaced`, the `encode(sha256(body), 'hex')` of the body the project
-- held, which the handler read under the row's lock in the save's own
-- transaction, since at the verdict the row holds the new one. Refused,
-- it names both and what would let it.
CREATE FUNCTION project.based(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT 'a body''s save merged the body hashed ' || coalesce(nullif(based.payload ->> 'base', ''), 'none')
      || ', but the project held the one hashed ' || coalesce(nullif(based.payload ->> 'replaced', ''), 'none')
      || '; merging the saved body into the snapshot and saving again would allow it'
  WHERE coalesce(based.payload ->> 'base', '') <> coalesce(based.payload ->> 'replaced', '');
END;

INSERT INTO cella.guard (op, fn, owner) VALUES ('project:body:save', 'project.based(jsonb)', 'project');

-- project:body:save: the saver reads the project, by the terms its row-level
-- policy reads it by, but for the whole state a write's transaction
-- sees, so that `discuss` in its circle alone saves no body its holder
-- cannot read: a mandate covering its circle for `read`, or for a power
-- that reads the feat. A write's transaction reads as its actor. Refused,
-- it names the circle and what would let them.
CREATE FUNCTION project.legible(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT 'a body''s save is by someone who does not read this project of ' || r.circle
      || '; a mandate there that reads it would allow it'
  FROM project.project r
  WHERE r.id = (legible.payload ->> 'project')
    AND (r.circle = ANY ((SELECT circle.reads('{project}'))::text[])) IS NOT TRUE;
END;

INSERT INTO cella.guard (op, fn, owner) VALUES ('project:body:save', 'project.legible(jsonb)', 'project');

-- project:body:save: the body set to the snapshot its entry carries, in hex,
-- or null where its body is personal and the entry keeps its commitment
-- (`cella.body_folded`).
CREATE FUNCTION project.fold_body_save(entry jsonb) RETURNS void
LANGUAGE sql
BEGIN ATOMIC
  UPDATE project.project SET body = cella.body_folded('project.project', 'id', fold_body_save.entry -> 'payload' ->> 'project', (fold_body_save.entry ->> 'n')::bigint, fold_body_save.entry -> 'payload' -> 'snapshot')
  WHERE id = fold_body_save.entry -> 'payload' ->> 'project';
END;

SELECT cella.lets_fold('project:body:save', 1, 'project.fold_body_save(jsonb)', 'project');
