-- Authority flows down the mandates. Every mandate has an issuer, the
-- circle whose motion adopted its policy, and every one the assembly did
-- not issue has a parent: a mandate its issuer holds as a whole for the
-- same power. So the mandates form a provenance tree by `parent`, whose
-- roots are the assembly's, the founding motion's first from the legal
-- form, and what is under a circle or a role is what it issued, never
-- where it sits, since circles never nest. A mandate is narrower than its parent: the same power,
-- a cap and a scope no wider and a term no longer. Revoking a mandate revokes every
-- mandate issued under it, down the tree, on the same day.

-- A mandate's cap in words, its amounts in its currency: up to a limit
-- a write, within a budget a period, or uncapped.
CREATE FUNCTION circle.cap("limit" cella.amount, budget cella.amount, per text, currency text) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT coalesce('up to ' || cella.money(cella.minor(cap."limit"), cap.currency) || ' a write',
                  'within ' || cella.money(cella.minor(cap.budget), cap.currency) || ' a ' || cap.per, 'uncapped');
END;

-- The circle a mandate's scope resolves to on its grantee `grantee`: none
-- for one on the whole coop; the circle itself for one on a circle; and
-- for `own` and `held` the grantee's circle, a circle itself, the circle
-- a role belongs to, a circle's role is held in or whose members it
-- names, and `*` for a role every circle has or the members of every
-- circle, held in each circle in turn, or a grantee the coop has not
-- made, which is no one circle. `held` covers one record of that
-- circle, the one a tenure is held for.
CREATE FUNCTION circle.resolves(scope text, grantee text) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE WHEN resolves.scope IN ('own', 'held')
    THEN coalesce((SELECT CASE g.kind WHEN 'circle' THEN g.id WHEN 'circle_role' THEN g.circle WHEN 'members' THEN g.circle ELSE r.circle END
                   FROM circle.grantee g LEFT JOIN circle.role r ON r.id = g.id
                   WHERE g.id = resolves.grantee), '*')
    ELSE resolves.scope END;
END;

-- A mandate's scope in words as it resolves on its grantee
-- (`circle.resolves`): the whole coop, a circle, `own` or `held` with
-- the circle it resolves to, or its holder's own records for `holder`.
CREATE FUNCTION circle.scope_words(scope text, grantee text) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN scope_words.scope IS NULL THEN 'the whole coop'
    WHEN scope_words.scope = 'holder' THEN 'its holder''s own records'
    WHEN scope_words.scope IN ('own', 'held') THEN scope_words.scope || ' ('
      || CASE r.circle WHEN '*' THEN 'each circle it is held in' ELSE r.circle || '''s' END || ')'
    ELSE scope_words.scope
  END
  FROM (SELECT circle.resolves(scope_words.scope, scope_words.grantee) AS circle) r;
END;

-- How a mandate of these values, granted to `grantee`, is wider than the
-- mandate `parent`, as a reason, or NULL when it is narrower: another
-- power; a cap wider than the parent's, where the parent is capped, which
-- a limit per write at most its limit or a budget over the same period at
-- most its budget is not; a scope wider than the parent's, where the
-- parent is scoped, which one resolving to the same circle is not, each
-- compared as it resolves on its own grantee (`circle.resolves`), never
-- as it is written, `own` to the grantee's circle; under `held`, only
-- `held`, and `held` under `own` or a circle where it is held in that
-- circle, since the record a tenure is held for is one of the circle it
-- is held in; `holder`, whose records may be of any circle, under the
-- whole coop or `holder` alone, and under `holder` only `holder`, which
-- resolves to no circle; a term from before the parent's, or until after it.
CREATE FUNCTION circle.wider(
  power text, grantee text, "limit" cella.amount, budget cella.amount, per text, scope text, "from" date, until date, parent bigint
) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN u.power <> wider.power THEN 'it grants ' || wider.power || ', not its parent''s ' || u.power
    WHEN (u."limit" IS NOT NULL OR u.budget IS NOT NULL)
      AND NOT coalesce(cella.minor(wider."limit") <= cella.minor(u."limit"), false)
      AND NOT coalesce(wider.per = u.per AND cella.minor(wider.budget) <= cella.minor(u.budget), false)
      THEN 'its cap, ' || circle.cap(wider."limit", wider.budget, wider.per, u.currency)
        || ', is wider than its parent''s, ' || circle.cap(u."limit", u.budget, u.per, u.currency)
    WHEN u.scope IS NOT NULL AND NOT coalesce(
        (u.scope <> 'held' OR wider.scope = 'held')
        AND circle.resolves(wider.scope, wider.grantee) = circle.resolves(u.scope, u.grantee), false)
      THEN 'it covers ' || circle.scope_words(wider.scope, wider.grantee) || ', wider than its parent, which covers '
        || circle.scope_words(u.scope, u.grantee) || ' alone'
    WHEN wider."from" < u."from" THEN 'it applies from ' || wider."from" || ', before its parent, from ' || u."from"
    WHEN u.until IS NOT NULL AND (wider.until IS NULL OR wider.until > u.until)
      THEN 'it outlasts its parent, which ends on ' || u.until
  END
  FROM circle.mandate u
  WHERE u.id = wider.parent;
END;

-- The first mandate standing on `day`, in force or yet to be, that is
-- neither a root the assembly issued nor issued under a parent its issuer
-- holds, standing with it, that it is narrower than, as a reason; or NULL
-- when every one is.
CREATE FUNCTION circle.overreach(day date) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT 'mandate ' || m.id || ' grants ' || m.power || ' to ' || m.grantee || ', issued by ' || m.issuer || CASE
      WHEN u.id IS NULL THEN ', which holds no mandate for ' || m.power || ' to issue it under'
      WHEN u.grantee <> m.issuer THEN ', under mandate ' || u.id || ', which is ' || u.grantee || '''s'
      WHEN u.revoked <= overreach.day
        THEN ', under mandate ' || u.id || ', revoked on ' || u.revoked || ', which revokes every mandate issued under it'
      ELSE ', is wider than mandate ' || u.id || ' it is issued under: '
        || circle.wider(m.power, m.grantee, m."limit", m.budget, m.per, m.scope, m."from", m.until, u.id)
    END
  FROM circle.mandate m
  LEFT JOIN circle.mandate u ON u.id = m.parent
  WHERE (m.revoked IS NULL OR m.revoked > overreach.day)
    AND (m.until IS NULL OR m.until > overreach.day)
    AND NOT (m.parent IS NULL AND m.issuer = circle.assembly())
    AND (u.id IS NULL
      OR u.grantee <> m.issuer
      OR u.revoked <= overreach.day
      OR circle.wider(m.power, m.grantee, m."limit", m.budget, m.per, m.scope, m."from", m.until, u.id) IS NOT NULL)
  ORDER BY m.id
  LIMIT 1;
END;

-- The adoption and end of a mandate policy, to which the motion feat
-- attaches it — after the write, every mandate standing is a root the
-- assembly issued, or is issued under a parent its issuer holds and is
-- narrower than it: a grant its issuer holds nothing to issue under, or
-- wider than its parent, is refused, as is a write that leaves a mandate
-- standing under one that no longer stands, which `circle.revoke` revokes
-- with it.
CREATE FUNCTION circle.narrows(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT circle.overreach(cella.verdict_date());
END;

-- A mandate's chain, from its root down to itself: each mandate on it,
-- its grantee and its issuer, and its depth, the root's 0. It reads as
-- its caller reads `circle.mandate`, so it stops below the first link
-- they do not read, the highest they read at depth 0, whose parent is
-- what tells it from the root.
CREATE FUNCTION circle.chain(mandate bigint) RETURNS TABLE (id bigint, grantee text, issuer text, depth int)
LANGUAGE sql STABLE
BEGIN ATOMIC
  WITH RECURSIVE up AS (
    SELECT m.id, m.grantee, m.issuer, m.parent, 0 AS height FROM circle.mandate m WHERE m.id = chain.mandate
    UNION ALL
    SELECT m.id, m.grantee, m.issuer, m.parent, up.height + 1 FROM circle.mandate m JOIN up ON m.id = up.parent
  )
  SELECT up.id, up.grantee, up.issuer, (max(up.height) OVER () - up.height)::int
  FROM up
  ORDER BY up.height DESC;
END;

-- A mandate and every mandate issued under it, down its provenance tree,
-- with the depth of each below it, its own 0.
CREATE FUNCTION circle.under(mandate bigint) RETURNS TABLE (id bigint, depth int)
LANGUAGE sql STABLE
BEGIN ATOMIC
  WITH RECURSIVE down AS (
    SELECT m.id, 0 AS depth FROM circle.mandate m WHERE m.id = under.mandate
    UNION ALL
    SELECT m.id, down.depth + 1 FROM circle.mandate m JOIN down ON m.parent = down.id
  )
  SELECT down.id, down.depth FROM down ORDER BY down.depth, down.id;
END;

-- Revokes a mandate on `day`, and with it every mandate issued under it,
-- down its provenance tree, that still stands then: one revoked later,
-- or not at all, is revoked that day; one revoked or expired by then is
-- left as it is. Returns those it revoked, the mandate first, then down
-- the tree.
CREATE FUNCTION circle.revoke(mandate bigint, day date) RETURNS bigint[]
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
DECLARE
  done bigint[];
BEGIN
  WITH gone AS (
    UPDATE circle.mandate m SET revoked = revoke.day
    FROM circle.under(revoke.mandate) u
    WHERE m.id = u.id
      AND (m.revoked IS NULL OR m.revoked > revoke.day)
      AND (m.until IS NULL OR m.until > revoke.day)
    RETURNING m.id, u.depth
  )
  SELECT coalesce(array_agg(g.id ORDER BY g.depth, g.id), '{}') INTO done FROM gone g;
  RETURN done;
END
$$;
COMMENT ON FUNCTION circle.revoke(bigint, date) IS 'audience: the app''s writes: revokes a mandate and those issued under it, under the write''s own verdict, and returns only their ids';
REVOKE EXECUTE ON FUNCTION circle.revoke(bigint, date) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION circle.revoke(bigint, date) TO cella_app;

-- The first mandate issued under `mandate`, down its tree, that still
-- stands after `day`, as a reason; or NULL when none does, as revoking
-- the mandate that day leaves it.
CREATE FUNCTION circle.outlives(mandate bigint, day date) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT 'mandate ' || m.id || ', issued under mandate ' || outlives.mandate || ', is not revoked with it on ' || outlives.day
  FROM circle.under(outlives.mandate) u
  JOIN circle.mandate m ON m.id = u.id
  WHERE u.depth > 0
    AND (m.revoked IS NULL OR m.revoked > outlives.day)
    AND (m.until IS NULL OR m.until > outlives.day)
  ORDER BY u.depth, m.id
  LIMIT 1;
END;
