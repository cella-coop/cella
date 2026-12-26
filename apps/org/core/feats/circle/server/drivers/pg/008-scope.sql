-- Whether a mandate's scope covers a record's owning circle `about`: a
-- mandate marking none covers the whole coop, every circle's records;
-- one on a circle that circle's alone; one on `own` those of the circle
-- `held`, where its holder is a member or holds the role; and one on `held` no circle's:
-- it covers the one record its holder's tenure is held for, as an end a
-- write binds, which `circle_person.unbound` judges. A scope is a condition on the
-- permission, never a place in a tree, and ownership grants nothing by
-- itself: this says only whether a mandate someone holds reaches a
-- record. `about` null is a question asked of no record, as reading asks
-- until it follows the mandates, which any mandate answers.
CREATE FUNCTION circle.covers(scope text, held text, about text) RETURNS boolean
LANGUAGE sql IMMUTABLE
RETURN covers.about IS NULL OR covers.scope IS NULL
  OR (covers.scope = 'own' AND covers.held = covers.about)
  OR (covers.scope NOT IN ('own', 'held') AND covers.scope = covers.about);

-- Whether a circle holds a collective mandate in force for a power on a
-- day over the circle `about`: a mandate whose grantee is the circle
-- itself, never one on a circle above or below it, nor one on any of its
-- roles, and whose scope covers `about` (`circle.covers`), `own` being
-- the circle itself. A scope is a condition on the permission, so a
-- circle holding `seat-member` on Web gives no seat in Brand. Only a
-- motion of that circle uses it, which the graft joining this feat to
-- motions checks.
CREATE FUNCTION circle.holds(circle text, power text, day date, about text) RETURNS boolean
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT EXISTS (
    SELECT FROM circle.mandate m
    JOIN circle.grantee g ON g.id = m.grantee AND g.kind = 'circle'
    WHERE m.grantee = holds.circle
      AND m.power = holds.power
      AND (m."from" IS NULL OR m."from" <= holds.day)
      AND (m.until IS NULL OR m.until > holds.day)
      AND (m.revoked IS NULL OR m.revoked > holds.day)
      AND circle.covers(m.scope, holds.circle, holds.about)
  );
END;
