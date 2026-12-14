CREATE SCHEMA blob;

CREATE SEQUENCE blob.number;
CREATE SEQUENCE blob.attached;

-- The most a blob may hold: 10 MiB, a scanned receipt or a signed
-- contract many times over.
CREATE FUNCTION blob.largest() RETURNS integer
LANGUAGE sql IMMUTABLE
RETURN 10485760;

-- What was uploaded, once: its name and media type as they were uploaded,
-- its size and its bytes, named by their BLAKE3, which anyone holding the
-- bytes can compute again; who uploaded it and on what day. `class` is
-- the retention class of the personal data it holds, `none` for the
-- coop's own, and `subject` whose data it is. A blob is no record of its
-- own: a file of the Drive points at it, or an attachment ties it to a
-- record by its Ref.
CREATE TABLE blob.blob (
  id text NOT NULL CHECK (id ~ '^bl-[0-9]{4,}$'),
  class text NOT NULL CHECK (class IN ('none', 'expense-receipt', 'payroll', 'profile')),
  subject text,
  name text NOT NULL CHECK (name <> ''),
  type text NOT NULL CHECK (type ~ '^[a-z]+/[a-z0-9.+-]+$'),
  size integer NOT NULL CHECK (size > 0 AND size <= blob.largest()),
  bytes bytea,
  hash bytea GENERATED ALWAYS AS (cella.digest(bytes)) STORED,
  uploader text NOT NULL,
  uploaded date NOT NULL,
  PRIMARY KEY (id, class),
  CHECK ((class = 'none') = (subject IS NULL)),
  CHECK (bytes IS NULL OR octet_length(bytes) = size)
) PARTITION BY LIST (class);

-- One part for each class, so that each registers its personal columns
-- under its own class and erasure redacts them by it: the coop's own
-- blobs, receipts, employment records and member records.
CREATE TABLE blob.shared PARTITION OF blob.blob FOR VALUES IN ('none');
CREATE TABLE blob.receipt PARTITION OF blob.blob FOR VALUES IN ('expense-receipt');
CREATE TABLE blob.contract PARTITION OF blob.blob FOR VALUES IN ('payroll');
CREATE TABLE blob.record PARTITION OF blob.blob FOR VALUES IN ('profile');

CREATE INDEX ON blob.blob (hash);
CREATE INDEX ON blob.blob (subject);

-- A blob never changes, but by the notary's redaction. Its `hash`,
-- generated from its bytes, which are compared, is not yet computed in
-- NEW while this runs, so it is left out.
CREATE FUNCTION blob.fixed() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF to_jsonb(NEW) - 'hash' = to_jsonb(OLD) - 'hash' THEN
    RETURN NEW;
  END IF;
  IF NOT cella.redacting() THEN
    RAISE EXCEPTION '% never changes once uploaded', OLD.id
      USING ERRCODE = 'triggered_action_exception';
  END IF;
  RETURN NEW;
END
$$;

CREATE TRIGGER fixed BEFORE UPDATE ON blob.blob
  FOR EACH ROW EXECUTE FUNCTION blob.fixed();

-- A blob attached to a record, by the record's Ref, `<kind>/<id>`, in the
-- record's owning circle; a blob is attached once. What may attach one is
-- the command of the feat keeping the record, under its own power and
-- guard.
CREATE TABLE blob.attachment (
  id text PRIMARY KEY DEFAULT 'at-' || to_char(nextval('blob.attached'), 'FM9999999999999990000') CHECK (id ~ '^at-[0-9]{4,}$'),
  circle text NOT NULL,
  record text NOT NULL CHECK (record ~ '^[a-z][a-z0-9-]*/.+$'),
  blob text NOT NULL UNIQUE
);

CREATE INDEX ON blob.attachment (record);

-- Why a blob is not the one a write says it stored, or null: uploaded by
-- the actor on the verdict date, of the class and about the subject the
-- write names, and holding its bytes. Each guard of a write that stores
-- one checks it so.
CREATE FUNCTION blob.stored(id text, class text, subject text) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN b.id IS NULL THEN 'no blob ' || coalesce(x.id, 'is named')
    WHEN b.uploader IS DISTINCT FROM cella.actor() OR b.uploaded IS DISTINCT FROM cella.verdict_date()
      THEN b.id || ' was not uploaded by this write'
    WHEN b.class IS DISTINCT FROM x.class THEN b.id || ' is of class ' || b.class || ', not ' || coalesce(x.class, 'none named')
    WHEN b.subject IS DISTINCT FROM x.subject THEN b.id || ' concerns another person than the write names: attach one about the person it names'
    WHEN b.bytes IS NULL THEN b.id || ' holds nothing'
  END
  FROM (SELECT stored.id, stored.class, stored.subject) x
  LEFT JOIN blob.blob b ON b.id = x.id;
END;

-- The app reads no blob and no attachment but through the three reads
-- below, each served behind the read of the record holding it: its rows
-- are under row-level security, which lets the app insert and read none,
-- and the guards role read them all.
ALTER TABLE blob.blob ENABLE ROW LEVEL SECURITY, FORCE ROW LEVEL SECURITY;
ALTER TABLE blob.shared ENABLE ROW LEVEL SECURITY, FORCE ROW LEVEL SECURITY;
ALTER TABLE blob.receipt ENABLE ROW LEVEL SECURITY, FORCE ROW LEVEL SECURITY;
ALTER TABLE blob.contract ENABLE ROW LEVEL SECURITY, FORCE ROW LEVEL SECURITY;
ALTER TABLE blob.record ENABLE ROW LEVEL SECURITY, FORCE ROW LEVEL SECURITY;
ALTER TABLE blob.attachment ENABLE ROW LEVEL SECURITY, FORCE ROW LEVEL SECURITY;
CREATE POLICY held ON blob.blob TO cella_app USING (false) WITH CHECK (true);
CREATE POLICY held ON blob.shared TO cella_app USING (false) WITH CHECK (true);
CREATE POLICY held ON blob.receipt TO cella_app USING (false) WITH CHECK (true);
CREATE POLICY held ON blob.contract TO cella_app USING (false) WITH CHECK (true);
CREATE POLICY held ON blob.record TO cella_app USING (false) WITH CHECK (true);
CREATE POLICY held ON blob.attachment TO cella_app USING (false) WITH CHECK (true);
CREATE POLICY guards ON blob.blob FOR SELECT TO cella_guards USING (true);
CREATE POLICY guards ON blob.attachment FOR SELECT TO cella_guards USING (true);

GRANT USAGE ON SCHEMA blob TO cella_app, cella_guards;
GRANT INSERT ON blob.blob, blob.attachment TO cella_app;
GRANT USAGE ON SEQUENCE blob.number, blob.attached TO cella_app;
GRANT SELECT ON blob.blob, blob.attachment TO cella_guards;

-- A blob's, or an attachment's blob's, name, media type, size, BLAKE3 in
-- hex, who uploaded it and on what day, and the Ref of the record it is
-- attached to, or null. Read past every policy, it is served only behind
-- the read of the record holding the blob: file's queries call it for
-- the files their reader reads, the shell for a record its viewer read.
CREATE FUNCTION blob.held(id text) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, pg_temp
BEGIN ATOMIC
  SELECT jsonb_build_object('id', b.id, 'name', b.name, 'type', b.type, 'size', b.size, 'hash', encode(b.hash, 'hex'),
                            'uploader', b.uploader, 'uploaded', to_char(b.uploaded, 'YYYY-MM-DD'),
                            'attachment', a.id, 'record', a.record)
  FROM blob.blob b
  LEFT JOIN blob.attachment a ON a.blob = b.id
  WHERE b.id = held.id OR a.id = held.id;
END;

COMMENT ON FUNCTION blob.held(text) IS 'audience: shared by ref: a blob''s particulars, served only behind the read of the record holding it';
REVOKE EXECUTE ON FUNCTION blob.held(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION blob.held(text) TO cella_app;

-- A blob's, or an attachment's blob's, bytes: null once erased. Served
-- only behind the read of the record holding it.
CREATE FUNCTION blob.content(id text) RETURNS bytea
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, pg_temp
BEGIN ATOMIC
  SELECT b.bytes
  FROM blob.blob b
  LEFT JOIN blob.attachment a ON a.blob = b.id
  WHERE b.id = content.id OR a.id = content.id;
END;

COMMENT ON FUNCTION blob.content(text) IS 'audience: shared by ref: a blob''s bytes, served only behind the read of the record holding it';
REVOKE EXECUTE ON FUNCTION blob.content(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION blob.content(text) TO cella_app;

-- The attachments of one record, by its Ref, the newest first, each with
-- its blob's name, type, size and day, and whether its bytes were erased.
-- Served only once the record's own read passes for the viewer.
CREATE FUNCTION blob.attachments(record text) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, pg_temp
BEGIN ATOMIC
  SELECT coalesce(jsonb_agg(jsonb_build_object('id', a.id, 'blob', b.id, 'name', b.name, 'type', b.type, 'size', b.size,
                                               'uploader', b.uploader, 'uploaded', to_char(b.uploaded, 'YYYY-MM-DD'),
                                               'erased', b.bytes IS NULL)
                            ORDER BY b.uploaded DESC, length(a.id) DESC, a.id DESC), '[]'::jsonb)
  FROM blob.attachment a
  JOIN blob.blob b ON b.id = a.blob
  WHERE a.record = attachments.record;
END;

COMMENT ON FUNCTION blob.attachments(text) IS 'audience: shared by ref: a record''s attachments, served only once the record''s own read passes';
REVOKE EXECUTE ON FUNCTION blob.attachments(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION blob.attachments(text) TO cella_app;
