-- A coop installs a feat, or a whole category, by motion: an
-- `install-feat` action of a motion of a circle holding `install-feats`
-- over the root, carried out at its close by `circle:circle:install`,
-- which membership-motion registers with its power. Core is always
-- installed, and so is a feat of the catalogue marked `builtin`; neither
-- is installed by motion; a retired feat is reinstated by one, its rows
-- as the coop left them (`017-retire.sql`). Ordered: an install
-- changes what every later write of the layout judges installed.

-- The feats `names` names, feats and categories separated by commas, in
-- the order of their names: a name is a feat of the catalogue first, not
-- `builtin`, else a category, every feat of it not `builtin`.
CREATE FUNCTION circle.named(names text) RETURNS SETOF text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT DISTINCT c.feat
  FROM unnest(string_to_array(coalesce(named.names, ''), ',')) n(raw)
  JOIN circle.catalogue c ON NOT c.builtin
    AND (c.feat = btrim(n.raw)
      OR (c.category = btrim(n.raw) AND NOT EXISTS (SELECT FROM circle.catalogue f WHERE f.feat = btrim(n.raw))))
  ORDER BY c.feat;
END;

-- What is wrong with installing `names` where the feats `installed` are
-- installed, or null: something named, each name a feat or a category of
-- the catalogue, none a feat always installed, a feat among them not
-- installed, none it would install keeping jurisdiction data and holding
-- none for the coop's country (`cella.jurisdiction`), and every feat each
-- one `requires` installed, always installed or named with it. Judged as
-- a motion proposes it, against
-- the coop's installs then, and as it is written, against those its
-- entry says there were.
CREATE FUNCTION circle.install_flaw(names text, installed text[]) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  WITH n AS (
    SELECT btrim(x) AS name, i FROM unnest(string_to_array(coalesce(install_flaw.names, ''), ',')) WITH ORDINALITY u(x, i)
    WHERE btrim(x) <> ''
  ),
  avail AS (
    SELECT c.feat FROM circle.catalogue c
    WHERE NOT c.builtin AND c.feat <> ALL (coalesce(install_flaw.installed, '{}'))
  ),
  offer AS (
    SELECT coalesce(nullif(
      coalesce('install one of ' || (SELECT string_agg(a.feat, ', ' ORDER BY a.feat) FROM avail a), '')
        || coalesce(', or a category, ' || (SELECT string_agg(DISTINCT c.category, ', ' ORDER BY c.category) FROM circle.catalogue c JOIN avail a ON a.feat = c.feat), ''),
      ''), 'every feat the build holds is installed') AS o
  ),
  -- The feats it would install that keep jurisdiction data and hold none
  -- for the coop's country, as its jurisdiction record names it.
  lacks AS (
    SELECT c.feat, c.countries, j.country
    FROM circle.catalogue c, cella.jurisdiction j
    WHERE c.feat IN (SELECT circle.named(install_flaw.names))
      AND c.feat IN (SELECT a.feat FROM avail a)
      AND c.countries IS NOT NULL
      AND j.country <> ALL (c.countries)
  )
  SELECT CASE
    WHEN NOT EXISTS (SELECT FROM n)
      THEN 'name a feat or a category to install: ' || (SELECT o FROM offer)
    WHEN EXISTS (SELECT FROM n WHERE n.name IN ('circle', 'person', 'policy')
                 OR n.name IN (SELECT c.feat FROM circle.catalogue c WHERE c.builtin))
      THEN (SELECT n.name FROM n WHERE n.name IN ('circle', 'person', 'policy')
              OR n.name IN (SELECT c.feat FROM circle.catalogue c WHERE c.builtin) ORDER BY n.i LIMIT 1)
        || ' is always installed: ' || (SELECT o FROM offer)
    WHEN EXISTS (SELECT FROM n WHERE n.name NOT IN (SELECT c.feat FROM circle.catalogue c)
                 AND n.name NOT IN (SELECT c.category FROM circle.catalogue c))
      THEN (SELECT n.name FROM n WHERE n.name NOT IN (SELECT c.feat FROM circle.catalogue c)
              AND n.name NOT IN (SELECT c.category FROM circle.catalogue c) ORDER BY n.i LIMIT 1)
        || ' is no feat or category the build holds: ' || (SELECT o FROM offer)
    WHEN NOT EXISTS (SELECT FROM circle.named(install_flaw.names) f WHERE f IN (SELECT a.feat FROM avail a))
      THEN (SELECT string_agg(n.name, ', ' ORDER BY n.i) FROM n) || ' is installed already: ' || (SELECT o FROM offer)
    WHEN EXISTS (SELECT FROM lacks)
      THEN (SELECT l.feat || ' holds no data for ' || l.country || ', the coop''s country, only for '
              || array_to_string(l.countries, ', ') || ': add its jurisdictions/' || lower(l.country) || '.ts, or install another feat'
            FROM lacks l ORDER BY l.feat LIMIT 1)
    ELSE (
      SELECT f.feat || ' requires ' || string_agg(r, ' and ' ORDER BY r) || ', which the coop has not installed: name '
        || CASE WHEN count(*) > 1 THEN 'them' ELSE 'it' END || ' in the install too'
      FROM circle.catalogue f
      CROSS JOIN unnest(f.requires) r
      WHERE f.feat IN (SELECT circle.named(install_flaw.names))
        AND f.feat <> ALL (coalesce(install_flaw.installed, '{}'))
        AND r <> ALL (coalesce(install_flaw.installed, '{}'))
        AND r NOT IN (SELECT circle.named(install_flaw.names))
        AND r NOT IN (SELECT c.feat FROM circle.catalogue c WHERE c.builtin)
      GROUP BY f.feat
      ORDER BY f.feat
      LIMIT 1
    )
  END;
END;

-- Whether the circle `decider` holds `install-feats` over the root on
-- `day`: a collective mandate in force for it whose scope covers the
-- assembly (`circle.covers`), the assembly's own for `own`, the assembly
-- where it names it, or every circle where it marks none. An install is
-- the coop's, so a mandate scoped to another circle installs nothing.
CREATE FUNCTION circle.installs_over_root(decider text, day date) RETURNS boolean
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT EXISTS (
    SELECT FROM circle.mandate m
    JOIN circle.grantee g ON g.id = m.grantee AND g.kind = 'circle'
    WHERE m.grantee = installs_over_root.decider
      AND m.power = 'install-feats'
      AND circle.covers(m.scope, installs_over_root.decider, circle.assembly())
      AND (m."from" IS NULL OR m."from" <= installs_over_root.day)
      AND (m.until IS NULL OR m.until > installs_over_root.day)
      AND (m.revoked IS NULL OR m.revoked > installs_over_root.day)
  );
END;

-- Installs the feats `feats`, reinstating a retired one: its handler and
-- its fold write it alike.
CREATE FUNCTION circle.install(feats text[]) RETURNS void
LANGUAGE sql
BEGIN ATOMIC
  INSERT INTO circle.installed_feat (feat) SELECT DISTINCT f FROM unnest(install.feats) f
  ON CONFLICT (feat) DO UPDATE SET retired = NULL WHERE circle.installed_feat.retired IS NOT NULL;
END;

-- Its WHENs are circle's rules, shared/models/rules.ts, compiled by its
-- driver, those over several records written by hand at their place;
-- _tests/conformance.test.ts holds them equal, and each THEN its rule's
-- words.

-- circle:circle:install — the names its entry carries are sound against
-- the feats it says were installed before it (`was`, `install_flaw`), its
-- `feats` those the names name that `was` lacks, and the coop's installs
-- now `was` and `feats` together, as its entry says. That the motion
-- it cites carries it is membership-motion's guard.
CREATE FUNCTION circle.installs(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN jsonb_typeof(payload -> 'feats') IS DISTINCT FROM 'array' OR jsonb_typeof(payload -> 'was') IS DISTINCT FROM 'array'
      THEN 'an install says the feats it installs and those installed before it. Give feats and was, each a list.'
    WHEN circle.install_flaw(payload ->> 'names', ARRAY(SELECT jsonb_array_elements_text(payload -> 'was'))) IS NOT NULL
      THEN 'the names ' || coalesce((payload ->> 'names')::text, 'none') || ' are no sound install (' || coalesce((circle.install_flaw(payload ->> 'names', ARRAY(SELECT jsonb_array_elements_text(payload -> 'was'))))::text, 'none') || '). Install feats the catalogue holds and the coop has not.'
    WHEN ARRAY(SELECT f FROM jsonb_array_elements_text(payload -> 'feats') f ORDER BY f)
        IS DISTINCT FROM ARRAY(SELECT f FROM circle.named(payload ->> 'names') f
                               WHERE f NOT IN (SELECT jsonb_array_elements_text(payload -> 'was')) ORDER BY f)
      THEN 'the install''s feats are not those its names, ' || coalesce((payload ->> 'names')::text, 'none') || ', name. Install what the names name, but what was installed.'
    WHEN ARRAY(SELECT circle.live())
        IS DISTINCT FROM ARRAY(SELECT f FROM (SELECT jsonb_array_elements_text(payload -> 'was') UNION SELECT jsonb_array_elements_text(payload -> 'feats')) x(f) ORDER BY f)
      THEN 'the coop does not have installed what the install of ' || coalesce((payload ->> 'names')::text, 'none') || ' says was installed. Install from what the coop has installed.'
  END;
END;

INSERT INTO cella.guard (op, fn, owner) VALUES
  ('circle:circle:install', 'circle.installs(jsonb)', 'circle');

-- circle:circle:install: the feats its entry names installed, from those
-- it says were installed before it.
CREATE FUNCTION circle.fold_install(entry jsonb) RETURNS void
LANGUAGE plpgsql AS $$
DECLARE
  p jsonb := entry -> 'payload';
BEGIN
  IF ARRAY(SELECT circle.live())
      IS DISTINCT FROM ARRAY(SELECT f FROM jsonb_array_elements_text(p -> 'was') f ORDER BY f) THEN
    RAISE EXCEPTION 'circle: entry % says the coop had % installed before it, where the fold has %', entry ->> 'n', p -> 'was',
      ARRAY(SELECT circle.live());
  END IF;
  PERFORM circle.install(ARRAY(SELECT jsonb_array_elements_text(p -> 'feats')));
END
$$;

SELECT cella.lets_fold('circle:circle:install', 1, 'circle.fold_install(jsonb)', 'circle');

-- The version of each domain event these commands make, which the notary
-- stamps on each of their entries (architecture/record-changes.md, "Domain events over
-- time").
SELECT cella.lets_version('circle:circle:install', 'installed', 1);
