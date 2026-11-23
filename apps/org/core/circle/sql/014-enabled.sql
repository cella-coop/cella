-- A feature's write in a circle that has not enabled it is refused: one
-- guard on every op a feat or a graft registers a power for, core's,
-- since what a circle enables is core's to say, as who may act is. A
-- circle enables what it shows (`circle.showing`): the root, the whole
-- layout; another, the features of the groups it shows but those it
-- hides. A feat's write needs its feat enabled in the circle its payload
-- names, a graft's every feat it joins. Core's own writes, circles,
-- people and the register, are never refused by it, nor the motion
-- feat's own, since a circle decides by motion whatever it shows, the
-- motion arranging its features among them; what a motion does is
-- refused as its effect, by the effect's own feat. A write naming no
-- circle, or one there is not, is not refused by it either: what else is
-- wrong with it is the other guards'. Disabling a feature keeps its rows,
-- read as before; only a new write in that circle is refused.

-- Whether `circle` has enabled the feature `feat`: it shows it.
CREATE FUNCTION circle.enabled(circle text, feat text) RETURNS boolean
LANGUAGE sql STABLE
RETURN EXISTS (SELECT FROM circle.showing(enabled.circle) s WHERE s.feat = enabled.feat);

-- The features an op concerns that a guard of enabling judges: those of
-- its slice, by the owner its power is registered under, a feat's its
-- own, a graft's each it joins, but core's, the motion feat's and
-- membership's, the coop's register, enabled at the root alone, which
-- every circle uses without showing it.
CREATE FUNCTION circle.concerns(op text) RETURNS SETOF text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT f FROM cella.power p
  CROSS JOIN LATERAL string_to_table(p.owner, '-') WITH ORDINALITY x(f, i)
  WHERE p.op = concerns.op AND f NOT IN ('circle', 'person', 'policy', 'motion', 'membership')
  ORDER BY x.i;
END;

-- Every op a feat or a graft registers a power for: each feature it
-- concerns (`circle.concerns`) is enabled in the circle its payload
-- names. Refused, it names the feature and the circle, what the circle
-- shows and that showing the feature there would allow it, by
-- `arrange-features` over the circle at once or by its motion; for a
-- feature the coop's layout leaves out, which no circle shows, that
-- arranging it into the layout would. It names no person.
CREATE FUNCTION circle.enabling(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN NOT EXISTS (SELECT FROM circle.feature l WHERE l.feat = f.feat)
      THEN f.feat || ' is enabled in no circle, ' || c.id || ' among them: the coop''s layout leaves it out; arranging it into the layout at '
        || coalesce(circle.assembly(), 'the assembly') || ', and showing it in ' || c.id || '''s features, would allow it'
    ELSE f.feat || ' is not enabled in ' || c.id || ', which shows ' || coalesce(nullif(circle.features(c.id), ''), 'no features')
      || ': showing ' || f.feat || ' in ' || c.id || '''s features (arrange-features) would allow it'
  END
  FROM circle.circle c
  CROSS JOIN LATERAL circle.concerns(cella.action()) f(feat)
  WHERE c.id = payload ->> 'circle' AND NOT circle.enabled(c.id, f.feat)
  LIMIT 1;
END;

-- The guard attaches to every op of a feat or a graft with a power,
-- registered as each migrates, after core's.
CREATE FUNCTION circle.attach() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT FROM circle.concerns(NEW.op)) THEN
    INSERT INTO cella.guard (op, fn, owner)
    VALUES (NEW.op, 'circle.enabling(jsonb)', 'circle');
  END IF;
  RETURN NULL;
END
$$;

CREATE TRIGGER enabling AFTER INSERT ON cella.power
  FOR EACH ROW EXECUTE FUNCTION circle.attach();
