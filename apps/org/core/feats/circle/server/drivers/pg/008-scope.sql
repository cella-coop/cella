-- Whether a mandate's scope covers a record's owning circle `about`: a
-- mandate marking none covers the whole org, every circle's records;
-- one on a circle that circle's alone; one on `own` those of the circle
-- `held`, where its holder is a member or holds the role; one on `held` no circle's:
-- it covers the one record its holder's tenure is held for, as an end a
-- write binds, which `circle_person.unbound` judges; and one on `holder`
-- no circle's either: it covers a record whose person is its holder, in
-- any circle, which `circle_person.reaches` judges by whose the record
-- is (`circle.whose`). A scope is a condition on the
-- permission, never a place in a tree, and ownership grants nothing by
-- itself: this says only whether a mandate someone holds reaches a
-- record. `about` null is a question asked of no record, as reading asks
-- until it follows the mandates, which any mandate answers.
CREATE FUNCTION circle.covers(scope text, held text, about text) RETURNS boolean
LANGUAGE sql IMMUTABLE
RETURN covers.about IS NULL OR covers.scope IS NULL
  OR (covers.scope = 'own' AND covers.held = covers.about)
  OR (covers.scope NOT IN ('own', 'held', 'holder') AND covers.scope = covers.about);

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

-- How an op reads whose record its payload concerns, the person a
-- mandate scoped `holder` must be to cover it: `fn`, `(payload jsonb) →
-- text`, that person's address, or null where the record is no one's;
-- or no `fn`, for an op whose payload names only its record's id or whose
-- record the write itself makes, whose record is its actor's own, its
-- feat's guard holding that it is (`circle.lets_actor_own`).
-- Each slice registers it for its own ops by `circle.lets_own` or
-- `circle.lets_actor_own`, in its migration, and never inserts the row
-- itself.
CREATE TABLE circle.own (
  op text PRIMARY KEY CHECK (op ~ '^[a-z-]+:[a-z-]+:[a-z-]+$'),
  fn regprocedure,
  owner text NOT NULL CHECK (owner ~ '^[a-z][a-z-]*$')
);

COMMENT ON TABLE circle.own IS 'registry: how an op reads whose record its payload concerns, as each slice registers it';

GRANT SELECT ON circle.own TO cella_app, cella_guards;
ALTER TABLE circle.own ENABLE ROW LEVEL SECURITY, FORCE ROW LEVEL SECURITY;
CREATE POLICY registry ON circle.own FOR SELECT TO cella_app USING (true);
CREATE POLICY registry_guards ON circle.own FOR SELECT TO cella_guards USING (true);

-- Registers how `op` reads whose record its payload concerns. `fn` reads
-- the payload alone, as a Ref's reading does (`cella.lets_ref`): an
-- IMMUTABLE function `(payload jsonb) RETURNS text`, declared so, in
-- `LANGUAGE sql` with a `BEGIN ATOMIC` body (or its one-statement form,
-- `RETURN`), bound as it is created, so what it reads is fixed when it
-- is made; any other is refused, and so is an op registered twice,
-- naming the slice that registered it.
CREATE FUNCTION circle.lets_own(op text, fn regprocedure, owner text) RETURNS void
LANGUAGE plpgsql SET search_path = pg_catalog, pg_temp AS $$
DECLARE
  held text;
BEGIN
  IF NOT EXISTS (
    SELECT FROM pg_proc p WHERE p.oid = lets_own.fn AND p.pronargs = 1 AND p.proargtypes[0] = 'jsonb'::regtype
      AND p.prorettype = 'text'::regtype AND p.prokind = 'f' AND p.provolatile = 'i') THEN
    RAISE EXCEPTION USING ERRCODE = '09000', MESSAGE = format(
      '%s reads whose record %s concerns by %s, which is no IMMUTABLE function (payload jsonb) RETURNS text',
      lets_own.owner, lets_own.op, lets_own.fn);
  END IF;
  IF NOT EXISTS (
    SELECT FROM pg_proc p JOIN pg_language l ON l.oid = p.prolang
    WHERE p.oid = lets_own.fn AND l.lanname = 'sql' AND p.prosqlbody IS NOT NULL) THEN
    RAISE EXCEPTION USING ERRCODE = '09000', MESSAGE = format(
      '%s reads whose record %s concerns by %s, which is no LANGUAGE sql function with a BEGIN ATOMIC body, bound as it is created',
      lets_own.owner, lets_own.op, lets_own.fn);
  END IF;
  SELECT o.owner INTO held FROM circle.own o WHERE o.op = lets_own.op;
  IF held IS NOT NULL THEN
    RAISE EXCEPTION USING ERRCODE = '09000', MESSAGE = format(
      '%s registers whose record %s concerns, which %s registered; an op registers it once', lets_own.owner, lets_own.op, held);
  END IF;
  INSERT INTO circle.own (op, fn, owner) VALUES (lets_own.op, lets_own.fn, lets_own.owner);
END
$$;

REVOKE EXECUTE ON FUNCTION circle.lets_own(text, regprocedure, text) FROM PUBLIC;

-- Registers that `op`'s record is its actor's own, for an op whose
-- payload names only its record's id or whose record the write itself
-- makes, so no function of the payload reads whose it is: its feat's own
-- guard holds that the record is the actor's, and core's guard on its
-- power takes the actor as its person (`circle_person.whose`). Each op
-- registered so is one `tools/whose.mjs` lists with why, a list that
-- only shrinks; an op registered twice is refused, naming the slice that
-- registered it.
CREATE FUNCTION circle.lets_actor_own(op text, owner text) RETURNS void
LANGUAGE plpgsql SET search_path = pg_catalog, pg_temp AS $$
DECLARE
  held text;
BEGIN
  SELECT o.owner INTO held FROM circle.own o WHERE o.op = lets_actor_own.op;
  IF held IS NOT NULL THEN
    RAISE EXCEPTION USING ERRCODE = '09000', MESSAGE = format(
      '%s registers whose record %s concerns, which %s registered; an op registers it once', lets_actor_own.owner, lets_actor_own.op, held);
  END IF;
  INSERT INTO circle.own (op, fn, owner) VALUES (lets_actor_own.op, NULL, lets_actor_own.owner);
END
$$;

REVOKE EXECUTE ON FUNCTION circle.lets_actor_own(text, text) FROM PUBLIC;

-- Whose record a write of `op` concerns, by its payload: the person its
-- registered function reads (`circle.own`), or null where the op
-- registers none or the record is no one's, so a mandate scoped `holder`
-- covers no write of it, or where it registers its record as its
-- actor's own, which `circle_person.whose` reads.
CREATE FUNCTION circle.whose(op text, payload jsonb) RETURNS text
LANGUAGE plpgsql STABLE SET search_path = pg_catalog, pg_temp AS $$
DECLARE
  call text;
  found text;
BEGIN
  SELECT format('SELECT %I.%I($1)', p.nspname, p.proname) INTO call
  FROM circle.own o
  CROSS JOIN LATERAL (SELECT p.proname, n.nspname FROM pg_catalog.pg_proc p JOIN pg_catalog.pg_namespace n ON n.oid = p.pronamespace WHERE p.oid = o.fn OFFSET 0) p
  WHERE o.op = whose.op;
  IF call IS NULL OR payload IS NULL THEN
    RETURN NULL;
  END IF;
  EXECUTE call INTO found USING payload;
  RETURN found;
END
$$;
