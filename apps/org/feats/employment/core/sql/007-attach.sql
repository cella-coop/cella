-- A worker's employment records, such as their signed contract and its
-- amendments, are attachments on the worker, core blob's: each a blob of
-- class payroll about the worker, tied to `workers/<address>` in the
-- worker's circle (blob's index.md, "Writes").

-- Its WHENs are employment's rules, core/ts/shared/models/rules.ts,
-- compiled by its driver, but its ELSE, core blob's check, which it marks
-- sqlOnly; core/ts/_tests/conformance.test.ts holds them equal.

-- employment:worker:attach — whoever hires attaches a worker's
-- employment record, a blob they uploaded by this write about that
-- worker, of class payroll; the membership feat checks the power.
CREATE FUNCTION employment.attaches(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN w.address IS NULL THEN 'the payload names no worker'
    WHEN a.id IS NULL THEN coalesce(x.blob, 'no record') || ' is not attached to the worker''s record'
    ELSE blob.stored(x.blob, 'payroll', w.address)
  END
  FROM (SELECT payload ->> 'worker' AS worker, payload ->> 'blob' AS blob, payload ->> 'attachment' AS attachment) x
  LEFT JOIN employment.worker w ON w.address = x.worker
  LEFT JOIN blob.attachment a ON a.id = x.attachment AND a.blob = x.blob AND a.record = 'workers/' || x.worker;
END;

INSERT INTO cella.guard (op, fn, owner) VALUES
  ('employment:worker:attach', 'employment.attaches(jsonb)', 'employment');

-- Who keeps the employment records: whoever hires.
INSERT INTO cella.power (op, power, amount, owner) VALUES
  ('employment:worker:attach', 'hire-worker', NULL, 'employment');

-- employment:worker:attach: the record's blob stored about the worker and
-- attached to their record, by core blob's fold of the write its handler
-- called, `attaching`, as its entry keeps it.
CREATE FUNCTION employment.fold_attach(entry jsonb) RETURNS void
LANGUAGE sql
BEGIN ATOMIC
  SELECT blob.fold_attaching((fold_attach.entry ->> 'n')::bigint, fold_attach.entry ->> 'actor',
                             (fold_attach.entry ->> 'date')::date, fold_attach.entry -> 'payload');
END;

SELECT cella.lets_fold('employment:worker:attach', 1, 'employment.fold_attach(jsonb)', 'employment');
