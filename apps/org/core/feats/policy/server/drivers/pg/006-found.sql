-- Policy's part of a coop's founding, the log's first entry: its first
-- policies, each a default of the coop's legal form, the root's procedure
-- among them (`policy:policy:found`), whose state the founding's write
-- runs inside its own and whose fold the founding's own fold calls.

-- policy:policy:found — a part of the founding, never a write of its
-- own: settled alone, whatever the log holds, it is refused, so no first
-- policy is adopted but by the founding motion its other parts carry and
-- under its own guard. Run inside the founding's write, as the
-- founding's op, this guard never judges it; its state reads the log
-- empty, and the founding's own guard judges the rest.
CREATE FUNCTION policy.founds(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT 'policy''s part of a founding, the first policies, is never a write of its own: it is written inside the founding''s write, the log''s first entry. Found the coop through membership-motion:scope:found.'::text;
END;

INSERT INTO cella.guard (op, fn, owner) VALUES
  ('policy:policy:found', 'policy.founds(jsonb)', 'policy');

-- policy:policy:found, and the founding whose own fold calls it: each
-- policy its entry carries under `policies`, adopted by `policy.adopt` on
-- the terms it carries, from the day it applies, taking its default; one
-- the register keeps under another id or hash than the entry's refuses,
-- naming both.
CREATE FUNCTION policy.fold_founded(entry jsonb) RETURNS void
LANGUAGE plpgsql AS $$
DECLARE
  a jsonb;
  made text;
  hashed text;
BEGIN
  FOR a IN SELECT x FROM jsonb_array_elements(coalesce(entry -> 'payload' -> 'policies', '[]')) WITH ORDINALITY y(x, at) ORDER BY y.at LOOP
    made := policy.adopt(a ->> 'circle', a ->> 'kind', a ->> 'legal', a ->> 'friendly', a ->> 'motion', (a ->> 'n')::integer,
                         (a ->> 'applies')::date, NULL, NULL, a ->> 'protected', a ->> 'takes');
    SELECT encode(p.hash, 'hex') INTO hashed FROM policy.policy p WHERE p.id = made;
    IF made IS DISTINCT FROM a ->> 'policy' OR hashed IS DISTINCT FROM a ->> 'hash' THEN
      RAISE EXCEPTION 'policy: entry % founds % hashed %, where the fold adopts % hashed %',
        entry ->> 'n', a ->> 'policy', a ->> 'hash', coalesce(made, 'none'), coalesce(hashed, 'none');
    END IF;
  END LOOP;
END
$$;

SELECT cella.lets_fold('policy:policy:found', 1, 'policy.fold_founded(jsonb)', 'policy');
SELECT cella.lets_version('policy:policy:found', 'registered', 1);
