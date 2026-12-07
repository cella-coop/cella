-- contact.contact's body: its free-form content, a Loro snapshot of core
-- body's blocks, set by each save an editor's browser signs, and always
-- one with a canonical form. Saving it needs `discuss` in its circle,
-- which every seat there holds, and that the saver reads the record.
ALTER TABLE contact.contact ADD COLUMN body bytea CHECK (body IS NULL OR cella.document_canonical(body) IS NOT NULL);

GRANT UPDATE (body) ON contact.contact TO cella_app;

-- A contact's body is personal (core body's index.md, "Personal bodies"):
-- its notes are about the person or party it is, so each save seals its
-- snapshot in the vault under the contact, of class `contact`, and its
-- entry keeps the commitment alone, as the founding carries the body a
-- seed writes; erasing a person redacts it with their other contact data.
INSERT INTO cella.personal (schema, tab, col, class, subject, owner) VALUES
  ('contact', 'contact', 'body', 'contact', 'id', 'contact');

INSERT INTO cella.power (op, power, amount, owner) VALUES
  ('contact:body:save', 'discuss', NULL, 'contact');

-- contact:body:save: the owning circle of the contact the save names, read from the
-- contact itself, never from the save's payload: circle-person's guard
-- judges the saver's power over it, and the guard below each
-- contributor's `discuss`.
CREATE FUNCTION contact.owning(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT r.circle FROM contact.contact r WHERE r.id = (owning.payload ->> 'contact');
END;

SELECT circle_person.register_owning('contact:body:save', 'contact.owning(jsonb)', 'contact');

-- contact:body:save: every person its entry names as a contributor since the last
-- save holds `discuss` in the record's circle on the verdict date, as
-- core body's session asks of each at every update. Refused, it counts
-- those who do not, never who, and what would let them. A save naming no record there is
-- has no owning circle, so this guard yields no reason on it:
-- circle-person's `empowered` refuses it as concerning no record.
CREATE FUNCTION contact.contributed(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT 'a body''s save names ' || count(*) || CASE count(*) WHEN 1 THEN ' contributor who holds' ELSE ' contributors who hold' END || ' no discuss in ' || contact.owning(contributed.payload)
      || ': a mandate granting it there, or saving without their edits, would allow it'
  FROM jsonb_array_elements_text(coalesce(contributed.payload -> 'contributors', '[]')) c
  WHERE NOT circle_person.may(c, 'discuss', NULL, contact.owning(contributed.payload), cella.verdict_date())
  HAVING count(*) > 0;
END;

INSERT INTO cella.guard (op, fn, owner) VALUES ('contact:body:save', 'contact.contributed(jsonb)', 'contact');

-- contact:body:save: the save's snapshot holds the body it replaces. Its `base`,
-- the hash of the saved body the browser merged, empty for none, is
-- `replaced`, the `encode(sha256(body), 'hex')` of the body the record
-- held, which the handler read under the row's lock in the save's own
-- transaction. Refused, it names both and what would let it.
CREATE FUNCTION contact.based(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT 'a body''s save merged the body hashed ' || coalesce(nullif(based.payload ->> 'base', ''), 'none')
      || ', but the record held the one hashed ' || coalesce(nullif(based.payload ->> 'replaced', ''), 'none')
      || '; merging the saved body into the snapshot and saving again would allow it'
  WHERE coalesce(based.payload ->> 'base', '') <> coalesce(based.payload ->> 'replaced', '');
END;

INSERT INTO cella.guard (op, fn, owner) VALUES ('contact:body:save', 'contact.based(jsonb)', 'contact');

-- contact:body:save: the saver reads the contact, by the terms its
-- row-level policy reads it by, but for the whole state a write's
-- transaction sees, so that `discuss` in its circle alone saves no body
-- its holder cannot read: a mandate covering its circle for `read`, or
-- for a power that reads the feat. A write's transaction reads as its
-- actor. Refused, it names the circle and what would let them.
CREATE FUNCTION contact.legible(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT 'a body''s save is by someone who does not read this contact of ' || r.circle
      || '; a mandate there that reads it would allow it'
  FROM contact.contact r
  WHERE r.id = (legible.payload ->> 'contact')
    AND (r.circle = ANY ((SELECT circle.reads('{contact}'))::text[])) IS NOT TRUE;
END;

INSERT INTO cella.guard (op, fn, owner) VALUES ('contact:body:save', 'contact.legible(jsonb)', 'contact');

-- contact:body:save: the body set to the snapshot its entry carries, in hex,
-- or null where its body is personal and the entry keeps its commitment
-- (`cella.body_folded`).
CREATE FUNCTION contact.fold_body_save(entry jsonb) RETURNS void
LANGUAGE sql
BEGIN ATOMIC
  UPDATE contact.contact SET body = cella.body_folded('contact.contact', 'id', fold_body_save.entry -> 'payload' ->> 'contact', (fold_body_save.entry ->> 'n')::bigint, fold_body_save.entry -> 'payload' -> 'snapshot')
  WHERE id = (fold_body_save.entry -> 'payload' ->> 'contact');
END;

SELECT cella.lets_fold('contact:body:save', 1, 'contact.fold_body_save(jsonb)', 'contact');
