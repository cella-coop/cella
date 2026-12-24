-- Person's part of a coop's founding, the log's first entry: its
-- founders as persons with their first devices (`person:person:found`),
-- whose state the founding's write runs inside its own and whose fold
-- the founding's own fold calls.

-- person:person:found — a part of the founding, never a write of its
-- own: settled alone, whatever the log holds, it is refused, so no
-- founder enrols a device but with the founding's other parts and its
-- own guard, and no scope opens that can never be founded. Run inside
-- the founding's write, as the founding's op, this guard never judges
-- it; its state reads the log empty, and the founding's own guard judges
-- the rest.
CREATE FUNCTION person.founds(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT 'person''s part of a founding, the founders and their devices, is never a write of its own: it is written inside the founding''s write, the log''s first entry. Found the coop through membership-motion:scope:found.'::text;
END;

INSERT INTO cella.guard (op, fn, owner) VALUES
  ('person:person:found', 'person.founds(jsonb)', 'person');

-- person:person:found, and the founding whose own fold calls it: each
-- founder its entry carries under `founders`, by their address and their
-- name's commitment, then their device by its key, algorithm and label's
-- commitment, on the entry's day, enrolled by no device.
CREATE FUNCTION person.fold_founders(entry jsonb) RETURNS void
LANGUAGE plpgsql AS $$
DECLARE
  f jsonb;
  n bigint := (entry ->> 'n')::bigint;
BEGIN
  FOR f IN SELECT x FROM jsonb_array_elements(coalesce(entry -> 'payload' -> 'founders', '[]')) x LOOP
    INSERT INTO person.person (address, name)
    VALUES (f ->> 'address', cella.commits('person.person.name', f ->> 'address', n, f -> 'name'));
    INSERT INTO person.device (key, alg, address, label, enrolled)
    VALUES (decode(f ->> 'key', 'hex'), f ->> 'alg', f ->> 'address',
            cella.commits('person.device.label', f ->> 'address', n, f -> 'label'), (entry ->> 'date')::date);
  END LOOP;
END
$$;

SELECT cella.lets_fold('person:person:found', 1, 'person.fold_founders(jsonb)', 'person');
SELECT cella.lets_version('person:person:found', 'entered', 1);
SELECT cella.lets_version('person:person:found', 'enrolled', 2);
