-- Circle's part of a coop's founding, the log's first entry: its root,
-- the one assembly, and its founders' seats (`circle:circle:found`),
-- whose state the founding's write runs inside its own and whose fold
-- the founding's own fold calls.

-- circle:circle:found — a part of the founding, never a write of its
-- own: settled alone, whatever the log holds, it is refused, so no root
-- comes in but with the founding's other parts and its own guard. Run
-- inside the founding's write, as the founding's op, this guard never
-- judges it; its state reads the log empty, and the founding's own guard
-- judges the rest.
CREATE FUNCTION circle.roots(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT 'circle''s part of a founding, the root and its seats, is never a write of its own: it is written inside the founding''s write, the log''s first entry. Found the coop through membership-motion:scope:found.'::text;
END;

INSERT INTO cella.guard (op, fn, owner) VALUES
  ('circle:circle:found', 'circle.roots(jsonb)', 'circle');

-- The root is made by this alone, which runs as its owner: the app role
-- inserts a circle by its id, name and purpose, never an assembly or its
-- procedure, so no write but the founding makes the root. It makes it
-- only on an empty log, where no assembly is, and says whether it did.
CREATE FUNCTION circle.found_root(id text, name text, purpose text, procedure text) RETURNS boolean
LANGUAGE sql SECURITY DEFINER SET search_path = pg_catalog, pg_temp
BEGIN ATOMIC
  WITH made AS (
    INSERT INTO circle.circle (id, name, assembly, purpose, procedure)
    SELECT found_root.id, found_root.name, true, found_root.purpose, found_root.procedure
    WHERE coalesce((SELECT h.n FROM cella.head h), 0) = 0
      AND NOT EXISTS (SELECT FROM circle.circle c WHERE c.assembly OR c.id = found_root.id)
    RETURNING 1
  )
  SELECT EXISTS (SELECT FROM made);
END;
COMMENT ON FUNCTION circle.found_root(text, text, text, text) IS 'audience: the app''s writes: makes the root, the one assembly, under the founding''s own verdict on an empty log, and returns only whether it did';
REVOKE EXECUTE ON FUNCTION circle.found_root(text, text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION circle.found_root(text, text, text, text) TO cella_app;

-- circle:circle:found, and the founding whose own fold calls it: the root
-- its entry carries under `root`, an assembly by the id, name, purpose
-- and procedure it names, and each founder's seat in it by its id, a
-- member of the circle from the entry's day; and the root's `member`
-- role, which each founder holds from that day by a tenure keyed by
-- their seat, as an admitted member comes to hold it
-- (`circle.fold_admitting`); then each circle it carries under `circles`,
-- made as a creation makes one, with each seat in it by its id from the
-- entry's day, and the feats it carries under `installs` installed
-- (`circle.install`).
CREATE FUNCTION circle.fold_root(entry jsonb) RETURNS void
LANGUAGE plpgsql AS $$
DECLARE
  r jsonb := entry -> 'payload' -> 'root';
BEGIN
  IF r IS NULL THEN
    RETURN;
  END IF;
  INSERT INTO circle.circle (id, name, assembly, purpose, procedure)
  VALUES (r ->> 'circle', r ->> 'name', true, coalesce(r ->> 'purpose', ''), r ->> 'procedure');
  INSERT INTO circle.member (id, circle, person, since)
  SELECT (s ->> 'seat')::bigint, r ->> 'circle', s ->> 'member', (entry ->> 'date')::date
  FROM jsonb_array_elements(coalesce(r -> 'seats', '[]')) WITH ORDINALITY x(s, at)
  ORDER BY x.at;
  INSERT INTO circle.role (id, circle, name, duty)
  VALUES ('member', r ->> 'circle', 'Member', 'every member, seated in the assembly; what every member may do is granted to it');
  INSERT INTO circle.tenure (id, holder, role, circle, since)
  SELECT (s ->> 'seat')::bigint, s ->> 'member', 'member', r ->> 'circle', (entry ->> 'date')::date
  FROM jsonb_array_elements(coalesce(r -> 'seats', '[]')) WITH ORDINALITY x(s, at)
  ORDER BY x.at;
  INSERT INTO circle.circle (id, name, purpose)
  SELECT c ->> 'circle', c ->> 'name', coalesce(c ->> 'purpose', '')
  FROM jsonb_array_elements(coalesce(entry -> 'payload' -> 'circles', '[]')) WITH ORDINALITY x(c, at)
  ORDER BY x.at;
  INSERT INTO circle.member (id, circle, person, since)
  SELECT (s ->> 'seat')::bigint, c ->> 'circle', s ->> 'member', (entry ->> 'date')::date
  FROM jsonb_array_elements(coalesce(entry -> 'payload' -> 'circles', '[]')) WITH ORDINALITY x(c, at),
       jsonb_array_elements(coalesce(c -> 'seats', '[]')) WITH ORDINALITY y(s, sat)
  ORDER BY x.at, y.sat;
  PERFORM circle.install(ARRAY(SELECT jsonb_array_elements_text(coalesce(entry -> 'payload' -> 'installs', '[]'))));
END
$$;

SELECT cella.lets_fold('circle:circle:found', 1, 'circle.fold_root(jsonb)', 'circle');
SELECT cella.lets_version('circle:circle:found', 'rooted', 1);
