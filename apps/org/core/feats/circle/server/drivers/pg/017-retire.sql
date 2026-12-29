-- A coop retires a feat, or a whole category, by motion, as it installs
-- one: a `retire-feat` action of a motion of a circle holding
-- `install-feats` over the root, carried out at its close by
-- `circle:circle:retire`, which membership-motion registers with its
-- power. Core's feats and a feat of the catalogue marked `builtin` are
-- never retired, nor a feat an installed one requires, until the feats
-- requiring it go; the grafts joining a feat retired retire with it. A
-- retired feat keeps its row of `circle.installed_feat`, with the day it
-- retired, and its rows; an install reinstates it. Ordered, as an install
-- is.

-- What is wrong with retiring `names` where the feats `installed` are
-- installed and not retired, or null: something named, each name a feat
-- or a category of the catalogue, none a feat always installed, a feat
-- among them installed, and no feat installed, `builtin` or not, and not
-- named with it requiring one of them. Judged as a motion proposes it,
-- against the coop's installs then, and as it is written, against those
-- its entry says there were.
CREATE FUNCTION circle.retire_flaw(names text, installed text[]) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  WITH n AS (
    SELECT btrim(x) AS name, i FROM unnest(string_to_array(coalesce(retire_flaw.names, ''), ',')) WITH ORDINALITY u(x, i)
    WHERE btrim(x) <> ''
  ),
  live AS (
    SELECT c.feat FROM circle.catalogue c
    WHERE NOT c.builtin AND c.feat = ANY (coalesce(retire_flaw.installed, '{}'))
  ),
  going AS (
    SELECT f FROM circle.named(retire_flaw.names) f WHERE f IN (SELECT l.feat FROM live l)
  ),
  offer AS (
    SELECT coalesce(nullif(
      coalesce('retire one of ' || (SELECT string_agg(l.feat, ', ' ORDER BY l.feat) FROM live l), '')
        || coalesce(', or a category, ' || (SELECT string_agg(DISTINCT c.category, ', ' ORDER BY c.category) FROM circle.catalogue c JOIN live l ON l.feat = c.feat), ''),
      ''), 'the coop has installed no feat it can retire') AS o
  )
  SELECT CASE
    WHEN NOT EXISTS (SELECT FROM n)
      THEN 'name a feat or a category to retire: ' || (SELECT o FROM offer)
    WHEN EXISTS (SELECT FROM n WHERE n.name IN ('circle', 'person', 'policy')
                 OR n.name IN (SELECT c.feat FROM circle.catalogue c WHERE c.builtin))
      THEN (SELECT n.name FROM n WHERE n.name IN ('circle', 'person', 'policy')
              OR n.name IN (SELECT c.feat FROM circle.catalogue c WHERE c.builtin) ORDER BY n.i LIMIT 1)
        || ' is always installed and never retired: ' || (SELECT o FROM offer)
    WHEN EXISTS (SELECT FROM n WHERE n.name NOT IN (SELECT c.feat FROM circle.catalogue c)
                 AND n.name NOT IN (SELECT c.category FROM circle.catalogue c))
      THEN (SELECT n.name FROM n WHERE n.name NOT IN (SELECT c.feat FROM circle.catalogue c)
              AND n.name NOT IN (SELECT c.category FROM circle.catalogue c) ORDER BY n.i LIMIT 1)
        || ' is no feat or category the build holds: ' || (SELECT o FROM offer)
    WHEN NOT EXISTS (SELECT FROM going)
      THEN (SELECT string_agg(n.name, ', ' ORDER BY n.i) FROM n) || ' is not installed: ' || (SELECT o FROM offer)
    ELSE (
      SELECT f.feat || ' requires ' || string_agg(r, ' and ' ORDER BY r) || ': name ' || f.feat
        || ' in the retire too, or retire it first'
      FROM circle.catalogue f
      CROSS JOIN unnest(f.requires) r
      WHERE (f.builtin OR f.feat = ANY (coalesce(retire_flaw.installed, '{}')))
        AND f.feat NOT IN (SELECT g.f FROM going g)
        AND r IN (SELECT g.f FROM going g)
      GROUP BY f.feat
      ORDER BY f.feat
      LIMIT 1
    )
  END;
END;

-- The grafts joining any of the feats `feats`, which retire with them, in
-- the order of their names: each owner the notary's registries name, of a
-- power, a guard or a fold, whose name joins one of them, a graft being
-- named by its feats.
CREATE FUNCTION circle.joints(feats text[]) RETURNS SETOF text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT o.owner FROM (
    SELECT p.owner FROM cella.power p
    UNION SELECT g.owner FROM cella.guard g
    UNION SELECT f.owner FROM cella.fold f
  ) o
  WHERE strpos(o.owner, '-') > 0
    AND EXISTS (SELECT FROM string_to_table(o.owner, '-') x(f) WHERE x.f = ANY (joints.feats))
  ORDER BY o.owner;
END;

-- Retires the feats `feats` on `day`, keeping each one's row: its handler
-- and its fold write it alike.
CREATE FUNCTION circle.retire(feats text[], day date) RETURNS void
LANGUAGE sql
BEGIN ATOMIC
  UPDATE circle.installed_feat i SET retired = retire.day
  WHERE i.feat = ANY (retire.feats) AND i.retired IS NULL;
END;

-- Its first WHEN is circle's rule, shared/models/rules.ts, compiled by
-- its driver, those over several records written by hand at their place;
-- _tests/conformance.test.ts holds them equal, and each THEN its rule's
-- words.

-- circle:circle:retire — the names its entry carries are sound against
-- the feats it says were installed and not retired before it (`was`,
-- `retire_flaw`), its `feats` those the names name that `was` holds, its
-- `grafts` those joining them (`circle.joints`), and the coop's installs
-- now `was` without `feats`, as its entry says. That the motion it cites
-- carries it is membership-motion's guard.
CREATE FUNCTION circle.retires(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN jsonb_typeof(payload -> 'feats') IS DISTINCT FROM 'array' OR jsonb_typeof(payload -> 'grafts') IS DISTINCT FROM 'array'
        OR jsonb_typeof(payload -> 'was') IS DISTINCT FROM 'array'
      THEN 'a retire says the feats it retires, the grafts that retire with them and those installed before it. Give feats, grafts and was, each a list.'
    WHEN circle.retire_flaw(payload ->> 'names', ARRAY(SELECT jsonb_array_elements_text(payload -> 'was'))) IS NOT NULL
      THEN 'the names ' || coalesce((payload ->> 'names')::text, 'none') || ' are no sound retire (' || coalesce((circle.retire_flaw(payload ->> 'names', ARRAY(SELECT jsonb_array_elements_text(payload -> 'was'))))::text, 'none') || '). Retire feats the coop installed that no installed feat requires.'
    WHEN ARRAY(SELECT f FROM jsonb_array_elements_text(payload -> 'feats') f ORDER BY f)
        IS DISTINCT FROM ARRAY(SELECT f FROM circle.named(payload ->> 'names') f
                               WHERE f IN (SELECT jsonb_array_elements_text(payload -> 'was')) ORDER BY f)
      THEN 'the retire''s feats are not those its names, ' || coalesce((payload ->> 'names')::text, 'none') || ', name. Retire what the names name of what was installed.'
    WHEN ARRAY(SELECT g FROM jsonb_array_elements_text(payload -> 'grafts') g ORDER BY g)
        IS DISTINCT FROM ARRAY(SELECT circle.joints(ARRAY(SELECT jsonb_array_elements_text(payload -> 'feats'))))
      THEN 'the retire''s grafts are not those joining the feats its names, ' || coalesce((payload ->> 'names')::text, 'none') || ', name. Retire the grafts joining its feats with them.'
    WHEN ARRAY(SELECT circle.live())
        IS DISTINCT FROM ARRAY(SELECT f FROM jsonb_array_elements_text(payload -> 'was') f
                               WHERE f NOT IN (SELECT jsonb_array_elements_text(payload -> 'feats')) ORDER BY f)
      THEN 'the coop does not have installed what the retire of ' || coalesce((payload ->> 'names')::text, 'none') || ' says was installed. Retire from what the coop has installed.'
  END;
END;

INSERT INTO cella.guard (op, fn, owner) VALUES
  ('circle:circle:retire', 'circle.retires(jsonb)', 'circle');

-- circle:circle:retire: the feats its entry names retired on its day,
-- from those it says were installed and not retired before it. Its
-- grafts are what the build joined them by as it was written, so the
-- fold reads none.
CREATE FUNCTION circle.fold_retire(entry jsonb) RETURNS void
LANGUAGE plpgsql AS $$
DECLARE
  p jsonb := entry -> 'payload';
BEGIN
  IF ARRAY(SELECT circle.live())
      IS DISTINCT FROM ARRAY(SELECT f FROM jsonb_array_elements_text(p -> 'was') f ORDER BY f) THEN
    RAISE EXCEPTION 'circle: entry % says the coop had % installed before it, where the fold has %', entry ->> 'n', p -> 'was',
      ARRAY(SELECT circle.live());
  END IF;
  PERFORM circle.retire(ARRAY(SELECT jsonb_array_elements_text(p -> 'feats')), (entry ->> 'date')::date);
END
$$;

SELECT cella.lets_fold('circle:circle:retire', 1, 'circle.fold_retire(jsonb)', 'circle');

-- The version of each domain event these commands make, which the notary
-- stamps on each of their entries (architecture/record-changes.md, "Domain events over
-- time").
SELECT cella.lets_version('circle:circle:retire', 'retired', 1);
