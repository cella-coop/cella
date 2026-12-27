CREATE SCHEMA file;

CREATE SEQUENCE file.number;

-- A file the coop keeps: a record pointing at its blob, core's, which
-- holds its name, media type, size and bytes, named by their BLAKE3, and
-- who uploaded it on what day. `class` is the retention class of the
-- personal data its blob holds, `none` for the coop's own, `subject` whose
-- data it is, and `uploader` who uploaded it: whom the file is shared
-- with, which its row-level policy reads. What it is attached to is the
-- graft's that attaches it.
CREATE TABLE file.file (
  circle text NOT NULL DEFAULT circle.assembly() REFERENCES circle.circle,
  id text PRIMARY KEY DEFAULT 'fi-' || to_char(nextval('file.number'), 'FM9999999999999990000'),
  blob text NOT NULL UNIQUE,
  class text NOT NULL CHECK (class IN ('none', 'expense-receipt', 'payroll', 'profile')),
  subject text,
  uploader text NOT NULL,
  CHECK ((class = 'none') = (subject IS NULL))
);

CREATE INDEX ON file.file (subject);

-- A file never changes; its blob, by the notary's redaction alone. Its
-- body, a free-form discussion, is not the file: an update that changes
-- no other column, its key included, passes, so a save repeated does too.
CREATE FUNCTION file.fixed() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF to_jsonb(NEW) - 'body' = to_jsonb(OLD) - 'body' THEN
    RETURN NEW;
  END IF;
  RAISE EXCEPTION '% never changes once uploaded', OLD.id
    USING ERRCODE = 'triggered_action_exception';
END
$$;

CREATE TRIGGER fixed BEFORE UPDATE ON file.file
  FOR EACH ROW EXECUTE FUNCTION file.fixed();

-- Whether a member may open a file's bytes by its own guard: the coop's
-- own files anyone may; a personal file, the person it concerns and who
-- uploaded it. A graft that sees a power over what the file is attached
-- to may open it to more.
CREATE FUNCTION file.opens(id text, actor text) RETURNS boolean
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT coalesce(bool_or(f.class = 'none' OR opens.actor IN (f.subject, f.uploader)), false)
  FROM file.file f WHERE f.id = opens.id;
END;

-- Why a file is not the one a write says it stored, or null: no such
-- file, or its blob's reason, `blob.stored`: uploaded by the actor on the
-- verdict date, of the class and about the subject the write names, and
-- holding its bytes. Each graft that attaches a file checks it so.
CREATE FUNCTION file.stored(id text, class text, subject text) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN f.id IS NULL THEN 'no file ' || coalesce(x.id, 'is named')
    ELSE blob.stored(f.blob, x.class, x.subject)
  END
  FROM (SELECT stored.id, stored.class, stored.subject) x
  LEFT JOIN file.file f ON f.id = x.id;
END;

-- Each WHEN of file.uploads is file's rules, shared/models/rules.ts,
-- compiled by its driver, and its THENs their words, its reason and its
-- fix with the values it read; _tests/conformance.test.ts holds them
-- equal. Its WHENs are file.stored's, of the class `none` and about no
-- one.

-- file:file:upload — a file of the coop's own, uploaded by the actor on
-- the verdict date; a personal file comes in through the graft that
-- attaches it, under that graft's guard.
CREATE FUNCTION file.uploads(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN f.id IS NULL THEN 'no file ' || coalesce(x.id::text, 'none') || '. Name the file the write uploaded.'
    WHEN b.uploader IS DISTINCT FROM cella.actor() OR b.uploaded IS DISTINCT FROM cella.verdict_date()
      THEN coalesce(f.id::text, 'none') || ' was not uploaded by this write. Upload it as yourself.'
    WHEN f.class IS DISTINCT FROM x.class
      THEN coalesce(f.id::text, 'none') || ' is of class ' || coalesce(f.class::text, 'none') || ', not ' || coalesce(x.class::text, 'none') || '. Upload a file of the coop''s own.'
    WHEN f.subject IS DISTINCT FROM x.subject
      THEN coalesce(f.id::text, 'none') || ' concerns another person than the write names. Upload a file that concerns no one.'
    WHEN b.bytes IS NULL THEN coalesce(f.id::text, 'none') || ' holds nothing. Upload its bytes.'
  END
  FROM (SELECT payload ->> 'file' AS id, 'none' AS class, NULL::text AS subject) x
  LEFT JOIN file.file f ON f.id = x.id
  LEFT JOIN blob.blob b ON b.id = f.blob;
END;

INSERT INTO cella.guard (op, fn, owner) VALUES
  ('file:file:upload', 'file.uploads(jsonb)', 'file');

-- Uploading a file is every person's right; file.uploads checks it is
-- theirs, uploaded by this write.
INSERT INTO cella.power (op, power, amount, owner) VALUES
  ('file:file:upload', 'upload-file', NULL, 'file');

-- A file of the coop's own is the root's: an upload names no circle, its
-- row the assembly's.
SELECT circle.register_rootward('file:file:upload', 'file');

GRANT USAGE ON SCHEMA file TO cella_app, cella_guards;
GRANT SELECT ON file.file TO cella_app, cella_guards;
GRANT INSERT ON file.file TO cella_app;
GRANT USAGE ON SEQUENCE file.number TO cella_app;

-- What the grafts joining file call, published as its queries
-- (architecture/package.md, "Queries in SQL").
COMMENT ON FUNCTION file.stored(text, text, text) IS 'query: why a file is not the one a write says it stored, or null';
