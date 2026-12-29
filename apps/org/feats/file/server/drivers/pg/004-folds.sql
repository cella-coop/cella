-- How each action that writes the file feat's schema applies to the state
-- before it (architecture/commands.md, "Folds"), and the fold of the write it
-- publishes, which a graft's fold calls as its handler calls it.

-- What `storing` stored, in the write of entry `n`, by its actor on its
-- day: the blob `stored` names, folded by blob's `blob.fold_storing`, of
-- the coop's own with its name and the bytes its entry keeps, personal
-- with its name `redacted` and its bytes null, as erasure leaves them;
-- then the file under the id it names, pointing at that blob, of its
-- class and about its subject.
CREATE FUNCTION file.fold_storing(n bigint, uploader text, uploaded date, stored jsonb) RETURNS void
LANGUAGE plpgsql AS $$
BEGIN
  PERFORM blob.fold_storing(n, uploader, uploaded, stored);
  INSERT INTO file.file (id, blob, class, subject, uploader)
  VALUES (stored ->> 'file', stored ->> 'blob', stored ->> 'class', stored ->> 'subject', uploader);
END
$$;

-- file:file:upload: the coop's own file, uploaded by the entry's actor
-- on its day.
CREATE FUNCTION file.fold_upload(entry jsonb) RETURNS void
LANGUAGE sql
BEGIN ATOMIC
  SELECT file.fold_storing((fold_upload.entry ->> 'n')::bigint, fold_upload.entry ->> 'actor',
                           (fold_upload.entry ->> 'date')::date, fold_upload.entry -> 'payload');
END;

SELECT cella.lets_fold('file:file:upload', 1, 'file.fold_upload(jsonb)', 'file');

-- The version of each domain event file's commands make, which the
-- notary stamps on each of their entries (architecture/record-changes.md, "Domain
-- events over time").
SELECT cella.lets_version('file:file:upload', 'stored', 1);
-- An upload's fold stores its blob by blob's `blob.fold_storing`, so it
-- makes core's blob's `hosted` too.
SELECT cella.lets_version('file:file:upload', 'hosted', 1);
