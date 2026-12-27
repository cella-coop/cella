-- A feature's write in a circle that has not enabled it is refused: one
-- guard on every op a feat or a graft registers a power for, core's,
-- since what a circle enables is core's to say, as who may act is. A
-- circle enables features by its own setting, `circle.enabled_feature`,
-- one row a feature, apart from what its sidebar shows: the groups it
-- shows and the features it hides draw its menu and change no write. A
-- circle is made enabling none; the root, too, enables only what its
-- rows say. A row changes under `arrange-features` over that circle, one
-- row a write: at once by whoever holds it by a seat
-- (`circle:feature:enable`), or by a motion of a circle holding it over
-- the circle (`circle:circle:enable`). A feat's write needs its feat
-- enabled in the circle of its record, a graft's every feat it joins,
-- each in the circle of its own end: an end a graft's link binds past
-- the record, in that end's circle, and every other feat in the
-- record's (`circle.ends`). Every such write names the circle of its record, as its
-- handler reads it from the record, or writes it there, inside the
-- write's transaction, never as the client's request gives it; a
-- graft's names the circle of the feat's record it attaches to. A write
-- whose record is the root's by design, as a file's upload, an entry's
-- post or a worker's hire, names none, and its feat registers its op so
-- (`circle.rootward`); any other write naming no circle is refused, as
-- its handler failing to name its record's circle. Core's own writes,
-- circles, people and the register, are never refused by it, nor the
-- motion feat's own, since a circle decides by motion whatever it
-- enables; what a motion does is refused as its effect, by the effect's
-- own feat. A write naming a circle there is not is not refused by it:
-- what else is wrong with it is the other guards'. Disabling a feature
-- keeps its rows, read as before; only a new write in that circle is
-- refused. A feat the coop retired is refused by it the same way in
-- every circle, and every graft joining it, since a retired feat is
-- built read-only: its rows read, its writes refused until a motion
-- reinstates it.

-- A feature a circle enables, by its schema: one the guard of enabling
-- judges (`circle.judged`).
CREATE TABLE circle.enabled_feature (
  circle text NOT NULL REFERENCES circle.circle,
  feat text NOT NULL CHECK (feat ~ '\S'),
  PRIMARY KEY (circle, feat)
);

-- The features installed (`circle.installed`) whose writes the guard of
-- enabling judges, in the order of their names: every one but core's,
-- the motion feat and membership, the coop's register, which every
-- circle uses without enabling it.
CREATE FUNCTION circle.judged() RETURNS SETOF text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT i FROM circle.installed() i
  WHERE i NOT IN ('circle', 'person', 'policy', 'field', 'motion', 'membership')
  ORDER BY i;
END;

-- Whether `circle` has enabled the feature `feat`: its row says so.
CREATE FUNCTION circle.enabled(circle text, feat text) RETURNS boolean
LANGUAGE sql STABLE
RETURN EXISTS (SELECT FROM circle.enabled_feature e WHERE e.circle = enabled.circle AND e.feat = enabled.feat);

-- The features `circle` enables, in the order of their names, separated
-- by commas; empty where it enables none.
CREATE FUNCTION circle.enables(circle text) RETURNS text
LANGUAGE sql STABLE
RETURN (SELECT coalesce(string_agg(e.feat, ', ' ORDER BY e.feat), '') FROM circle.enabled_feature e WHERE e.circle = enables.circle);

-- The features an op concerns that a guard of enabling judges: those of
-- its slice, by the owner its power is registered under, a feat's its
-- own, a graft's each it joins, but core's, the motion feat's and
-- membership's, which `circle.judged` leaves out too.
CREATE FUNCTION circle.concerns(op text) RETURNS SETOF text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT f FROM cella.power p
  CROSS JOIN LATERAL string_to_table(p.owner, '-') WITH ORDINALITY x(f, i)
  WHERE p.op = concerns.op AND f NOT IN ('circle', 'person', 'policy', 'field', 'motion', 'membership')
  ORDER BY x.i;
END;

-- Each guard's WHENs are circle's rules, shared/models/rules.ts,
-- compiled by its driver, a flaw a motion's proposal judges too written
-- by hand at its place; _tests/conformance.test.ts holds them equal,
-- and each THEN its rule's words.
-- `circle.enabling` is SQL's alone: no CASE, on every op with a power.

-- The ops whose record is the root's by design, whose payload names no
-- circle: each registered by the feat whose op it is, in its own
-- migration, by `register_rootward`, and never inserted by hand. The
-- guard of enabling lets such a write naming no circle, and refuses any
-- other.
CREATE TABLE circle.rootward (
  op text PRIMARY KEY CHECK (op ~ '^[a-z-]+:[a-z-]+:[a-z-]+$'),
  owner text NOT NULL CHECK (owner = split_part(op, ':', 1))
);

COMMENT ON TABLE circle.rootward IS 'registry: the ops whose record is the root''s by design, as each feat registers them';

GRANT SELECT ON circle.rootward TO cella_app, cella_guards;
ALTER TABLE circle.rootward ENABLE ROW LEVEL SECURITY, FORCE ROW LEVEL SECURITY;
CREATE POLICY registry ON circle.rootward FOR SELECT TO cella_app USING (true);
CREATE POLICY registry_guards ON circle.rootward FOR SELECT TO cella_guards USING (true);

CREATE FUNCTION circle.register_rootward(op text, owner text) RETURNS void
LANGUAGE sql
BEGIN ATOMIC
  INSERT INTO circle.rootward (op, owner) VALUES (register_rootward.op, register_rootward.owner);
END;

REVOKE EXECUTE ON FUNCTION circle.register_rootward(text, text) FROM PUBLIC;

-- Each feature a write of `op` concerns (`circle.concerns`, in its
-- order, `i`) with each circle it is judged in, by its payload: the
-- circles the notary's `cella.owning` gives, the set the power's guard
-- judges, in its order, `n`; first the circle of the record the write
-- concerns, then that of each record a graft's link binds past it, each
-- with the power that end's feat names over its records. A feature is
-- judged in the circle of each end, past the first, whose power it names
-- over its records (`cella.reading`), and otherwise in the record's, but
-- only where the payload names a circle: a write whose record is the
-- root's by design names none, and is judged in no circle. A circle is
-- null where its record is not there, for the other guards to refuse.
CREATE FUNCTION circle.ends(op text, payload jsonb) RETURNS TABLE (feat text, i bigint, circle text, n bigint)
LANGUAGE sql STABLE
BEGIN ATOMIC
  WITH o AS (
    SELECT o.circle, o.power, o.n FROM cella.owning(ends.op, ends.payload) WITH ORDINALITY o(circle, power, n)
  ), f AS (
    SELECT f.feat, f.i,
      ARRAY(SELECT o.n FROM o WHERE o.n > 1 AND EXISTS (SELECT FROM cella.reading r WHERE r.owner = f.feat AND r.power = o.power)) AS bound
    FROM circle.concerns(ends.op) WITH ORDINALITY f(feat, i)
  )
  SELECT f.feat, f.i, o.circle, o.n
  FROM f JOIN o ON o.n = ANY (f.bound) OR (cardinality(f.bound) = 0 AND o.n = 1 AND ends.payload ->> 'circle' IS NOT NULL)
  ORDER BY f.i, o.n;
END;

-- Every op a feat or a graft registers a power for: no feature it
-- concerns (`circle.concerns`) is retired, since a retired feat, and a
-- graft that retired with it, is built read-only; its payload names
-- a circle, its record's, unless its feat registers it the root's by
-- design (`circle.rootward`), and each feature it concerns is enabled in
-- the circle of its own end (`circle.ends`), in their order. Refused for
-- a feat retired, it names the feat and that a motion reinstating it
-- would allow it; for naming no circle, it names the op and says its
-- handler names its record's circle; for a feature, it names the feature
-- and the circle, what the circle enables and that enabling the feature
-- there would allow it, by `arrange-features` over the circle at once or
-- by its motion, an end's saying first that the op binds a record of
-- that circle. It names no person.
CREATE FUNCTION circle.enabling(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT coalesce(
    (SELECT f.feat || ' is retired: a motion reinstating ' || f.feat || ' (install-feat, install-feats) would allow it'
     FROM circle.concerns(cella.action()) WITH ORDINALITY f(feat, i)
     WHERE f.feat IN (SELECT circle.retired())
     ORDER BY f.i
     LIMIT 1),
    (SELECT cella.action() || ' names no circle: its handler names the circle of the record it writes, read from the record, '
        || 'or its feat registers it the root''s by design (circle.register_rootward)'
     WHERE payload ->> 'circle' IS NULL
       AND EXISTS (SELECT FROM circle.concerns(cella.action()))
       AND NOT EXISTS (SELECT FROM circle.rootward r WHERE r.op = cella.action())),
    (SELECT CASE WHEN e.n > 1 THEN cella.action() || ' binds a record of ' || c.id || ': ' ELSE '' END
        || e.feat || ' is not enabled in ' || c.id || ', which enables ' || coalesce(nullif(circle.enables(c.id), ''), 'no feature')
        || ': enabling ' || e.feat || ' in ' || c.id || ' (enable-feature, arrange-features) would allow it'
     FROM circle.ends(cella.action(), payload) e
     JOIN circle.circle c ON c.id = e.circle
     WHERE NOT circle.enabled(c.id, e.feat)
     ORDER BY e.i, e.n
     LIMIT 1));
END;

-- The guard attaches to every op of a feat or a graft with a power,
-- registered as each migrates, after core's.
CREATE FUNCTION circle.attach() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT FROM circle.concerns(NEW.op)) THEN
    INSERT INTO cella.guard (op, fn, owner)
    VALUES (NEW.op, 'circle.enabling(jsonb)', 'circle')
    ON CONFLICT DO NOTHING;
  END IF;
  RETURN NULL;
END
$$;

CREATE TRIGGER enabling AFTER INSERT ON cella.power
  FOR EACH ROW EXECUTE FUNCTION circle.attach();

-- What is wrong with `circle` enabling the feature `feature`, or not,
-- or null: the circle is one there is, the root among them, and the
-- feature one the guard of enabling judges (`circle.judged`). Judged as a
-- motion proposes it, and again as it is written, by the motion or at
-- once.
CREATE FUNCTION circle.enable_flaw(circle text, feature text) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN c.id IS NULL
      THEN 'no circle ' || coalesce(enable_flaw.circle, 'is named') || ': a circle there is, by its id, enables features'
    WHEN coalesce(enable_flaw.feature, '') NOT IN (SELECT circle.judged())
      THEN coalesce(nullif(enable_flaw.feature, ''), 'no feature') || ' is no feature a circle enables: enable one of '
        || coalesce((SELECT string_agg(j, ', ') FROM circle.judged() j), 'none')
  END
  FROM (SELECT enable_flaw.circle AS circle) p
  LEFT JOIN circle.circle c ON c.id = p.circle;
END;

-- circle:feature:enable and circle:circle:enable — the circle enables
-- the feature its entry names, or does not, as its entry says
-- (`enabled`), at once by a holder of `arrange-features` over the circle
-- or by the motion it cites; a sound row (`circle.enable_flaw`) that
-- changes what its entry says it was (`was`), which its handler read
-- under the circle's lock. One row alone; ordered on that row: two
-- opposite writes of one row do not commute, so a write whose `was` is
-- stale, as one that changes nothing, is refused here and fails its
-- fold.
CREATE FUNCTION circle.enabled_as(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN jsonb_typeof(payload -> 'enabled') IS DISTINCT FROM 'boolean'
      THEN 'a feature is enabled or not. Say which, enabled true or false.'
    WHEN jsonb_typeof(payload -> 'was') IS DISTINCT FROM 'boolean'
      THEN 'a feature''s write says whether it was enabled before. Say which, was true or false.'
    WHEN circle.enable_flaw(payload ->> 'circle', payload ->> 'feature') IS NOT NULL
      THEN 'the circle ' || coalesce((payload ->> 'circle')::text, 'none') || ' or the feature ' || coalesce((payload ->> 'feature')::text, 'none') || ' is none there is to enable (' || coalesce(circle.enable_flaw(payload ->> 'circle', payload ->> 'feature')::text, 'none') || '). Enable a feature the coop installed in a circle there is.'
    WHEN (payload ->> 'was')::boolean = (payload ->> 'enabled')::boolean AND (payload ->> 'enabled')::boolean = TRUE
      THEN 'the circle ' || coalesce((payload ->> 'circle')::text, 'none') || ' enables the feature ' || coalesce((payload ->> 'feature')::text, 'none') || ' so already. Enable or disable another feature.'
    WHEN (payload ->> 'was')::boolean = (payload ->> 'enabled')::boolean AND (payload ->> 'enabled')::boolean = FALSE
      THEN 'the circle ' || coalesce((payload ->> 'circle')::text, 'none') || ' does not enable the feature ' || coalesce((payload ->> 'feature')::text, 'none') || ' so already. Enable or disable another feature.'
    WHEN circle.enabled(payload ->> 'circle', payload ->> 'feature') <> (payload ->> 'enabled')::boolean
      THEN 'the circle ' || coalesce((payload ->> 'circle')::text, 'none') || ' does not enable the feature ' || coalesce((payload ->> 'feature')::text, 'none') || ' as its entry says. Enable it as the entry says.'
  END;
END;

-- A circle's row set as a write gives it: a feature enabled or not;
-- none where the circle is none there is, for the guard to refuse. Its
-- handler, its fold and the seed write it alike.
CREATE FUNCTION circle.enable(circle text, feature text, enabled boolean) RETURNS void
LANGUAGE sql
BEGIN ATOMIC
  DELETE FROM circle.enabled_feature e WHERE e.circle = enable.circle AND e.feat = enable.feature AND NOT enable.enabled;
  INSERT INTO circle.enabled_feature (circle, feat)
  SELECT c.id, enable.feature FROM circle.circle c
  WHERE c.id = enable.circle AND enable.enabled
  ON CONFLICT DO NOTHING;
END;

-- A holder's own write needs `arrange-features` over the circle its
-- payload names, by a mandate on a seat; a motion's,
-- `circle:circle:enable`, needs it as the motion's circle's collective
-- mandate, which the graft citing the motion registers in `motion.cites`.
INSERT INTO cella.power (op, power, amount, owner) VALUES
  ('circle:feature:enable', 'arrange-features', NULL, 'circle');
INSERT INTO cella.guard (op, fn, owner) VALUES
  ('circle:feature:enable', 'circle.enabled_as(jsonb)', 'circle'),
  ('circle:circle:enable', 'circle.enabled_as(jsonb)', 'circle');

GRANT SELECT ON circle.enabled_feature TO cella_app, cella_guards;
GRANT INSERT, DELETE ON circle.enabled_feature TO cella_app;

-- A circle's features enabled are the structure's, read as the circles
-- are.
ALTER TABLE circle.enabled_feature ENABLE ROW LEVEL SECURITY, FORCE ROW LEVEL SECURITY;
CREATE POLICY structure ON circle.enabled_feature TO cella_app
  USING ((SELECT circle.whole()) OR (SELECT circle.inside())
    OR (SELECT circle.published('circles'))) WITH CHECK (true);
CREATE POLICY structure_guards ON circle.enabled_feature FOR SELECT TO cella_guards USING (true);

-- circle:feature:enable and circle:circle:enable: the row its entry
-- names set as it says, from what it says the row was, a seat's write
-- and a motion's fold the same.
CREATE FUNCTION circle.fold_enable(entry jsonb) RETURNS void
LANGUAGE plpgsql AS $$
DECLARE
  p jsonb := entry -> 'payload';
BEGIN
  IF circle.enabled(p ->> 'circle', p ->> 'feature') IS DISTINCT FROM (p ->> 'was')::boolean THEN
    RAISE EXCEPTION 'circle: entry % says that before it % enabling % was %, where the fold has the opposite', entry ->> 'n', p ->> 'circle', p ->> 'feature', p ->> 'was';
  END IF;
  PERFORM circle.enable(p ->> 'circle', p ->> 'feature', (p ->> 'enabled')::boolean);
END
$$;

SELECT cella.lets_fold('circle:feature:enable', 1, 'circle.fold_enable(jsonb)', 'circle');
SELECT cella.lets_fold('circle:circle:enable', 1, 'circle.fold_enable(jsonb)', 'circle');

-- The version of each domain event these commands make, which the notary
-- stamps on each of their entries (architecture/record-changes.md, "Domain events over
-- time").
SELECT cella.lets_version('circle:feature:enable', 'enabled', 1);
SELECT cella.lets_version('circle:circle:enable', 'enabled', 1);
