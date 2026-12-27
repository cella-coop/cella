-- The folds of the writes blob publishes (architecture/commands.md, "Folds"),
-- which the fold of each command calling them calls, as its handler calls
-- the write.

-- What `storing` stored, in the write of entry `n`, by its actor on its
-- day: the blob under the id `stored` names, of its class and about its
-- subject, with its type and size. The coop's own blob folds with its
-- name and its bytes, which its entry keeps in base64, as the member
-- signed them, and which must hash to the BLAKE3 the entry names; a
-- personal blob's name and bytes, which its entry keeps as commitments,
-- the bytes' to their BLAKE3, fold as erasure leaves them, its name
-- `redacted` and its bytes null.
CREATE FUNCTION blob.fold_storing(n bigint, uploader text, uploaded date, stored jsonb) RETURNS void
LANGUAGE plpgsql AS $$
DECLARE
  class text := stored ->> 'class';
  part text := CASE class WHEN 'none' THEN 'shared' WHEN 'expense-receipt' THEN 'receipt' WHEN 'payroll' THEN 'contract' WHEN 'profile' THEN 'record' END;
  made text;
BEGIN
  IF part IS NULL THEN
    RAISE EXCEPTION 'blob: entry % stores % of class %, which no part keeps', n, stored ->> 'blob', coalesce(class, 'none named');
  END IF;
  IF class = 'none' THEN
    INSERT INTO blob.blob (id, class, subject, name, type, size, bytes, uploader, uploaded)
    VALUES (stored ->> 'blob', class, NULL, stored ->> 'name', stored ->> 'type', (stored ->> 'size')::integer,
            decode(stored ->> 'bytes', 'base64'), uploader, uploaded)
    RETURNING encode(hash, 'hex') INTO made;
    IF made IS DISTINCT FROM stored ->> 'hash' THEN
      RAISE EXCEPTION 'blob: entry % stores % hashing to %, but its bytes hash to %', n, stored ->> 'blob', stored ->> 'hash', coalesce(made, 'nothing');
    END IF;
  ELSE
    PERFORM cella.commits('blob.' || part || '.bytes', stored ->> 'subject', n, stored -> 'hash');
    INSERT INTO blob.blob (id, class, subject, name, type, size, bytes, uploader, uploaded)
    VALUES (stored ->> 'blob', class, stored ->> 'subject',
            cella.commits('blob.' || part || '.name', stored ->> 'subject', n, stored -> 'name'),
            stored ->> 'type', (stored ->> 'size')::integer, NULL, uploader, uploaded);
  END IF;
END
$$;

-- What `attaching` attached, in the write of entry `n`: the blob it
-- stored, folded as `storing` makes it, tied to the record its entry
-- names, in that record's circle, under the attachment's id.
CREATE FUNCTION blob.fold_attaching(n bigint, uploader text, uploaded date, attached jsonb) RETURNS void
LANGUAGE plpgsql AS $$
BEGIN
  PERFORM blob.fold_storing(n, uploader, uploaded, attached);
  INSERT INTO blob.attachment (id, circle, record, blob)
  VALUES (attached ->> 'attachment', attached ->> 'circle', attached ->> 'record', attached ->> 'blob');
END
$$;
