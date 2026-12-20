-- employment:worker:hire — the hire carries the worker's first device and
-- enrols it in its own transaction: the key its payload names, under the
-- worker's address, on the verdict date, enrolled by no device. A worker
-- signs their own writes from their first day, member or not; a hire with
-- no device is refused, so no one is hired unable to sign.
--
-- Its WHENs are employment's rules, shared/models/rules.ts, compiled
-- by its driver, but the device enrolled, core person's record, which it
-- marks sqlOnly; _tests/conformance.test.ts holds them equal.
CREATE FUNCTION employment.carries(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN p.key IS NULL THEN 'the worker is hired with no first device. Hire them with the key of their first device.'
    WHEN NOT EXISTS (
      SELECT FROM person.device d
      WHERE encode(d.key, 'hex') = p.key AND d.address = p.worker AND d.enrolled = cella.verdict_date() AND d.enrolled_by IS NULL
    ) THEN 'the worker''s first device, ' || coalesce(left(p.key, 16)::text, 'none') || ', was not enrolled by this hire. Enrol the device in the hire''s own write.'
  END
  FROM (SELECT payload ->> 'worker' AS worker, payload ->> 'key' AS key) p;
END;

INSERT INTO cella.guard (op, fn, owner) VALUES ('employment:worker:hire', 'employment.carries(jsonb)', 'employment');

