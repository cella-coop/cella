-- The algorithms a scope accepts (signatures.md, "The algorithms a scope
-- accepts"): a device's key is enrolled, and a device signs a new write,
-- only in an algorithm on this list, with no last day or one not yet past
-- on the write's verdict date. A scope is its database, so its list is
-- rows here, beside its change flags; no entry carries it, since an entry
-- in the log stays valid whatever the list later says: `cella.verify_log`
-- checks a signature alone and a fold calls no keyring. Only the operator,
-- as the database's owner, changes it (`cella algorithm accept|refuse`, by
-- `cella.accept` and `cella.refuse`), never a member and never a motion.
CREATE TABLE cella.accepted (
  alg text PRIMARY KEY CHECK (alg IN ('ed25519', 'p256')),
  until date
);
REVOKE ALL ON cella.accepted FROM PUBLIC;
GRANT SELECT ON cella.accepted TO PUBLIC;
INSERT INTO cella.accepted (alg) VALUES ('ed25519'), ('p256');

-- Why the scope does not accept a key in `alg` on the verdict date, with
-- what would fix it and the algorithms it does accept, or NULL where it
-- does. Its last day is the last accepted, so the day after is refused.
CREATE FUNCTION cella.accepting(alg text) RETURNS text
LANGUAGE sql STABLE PARALLEL SAFE
SET search_path = pg_catalog, pg_temp
BEGIN ATOMIC
  WITH today AS (SELECT cella.verdict_date() AS d),
  held AS (SELECT a.alg, a.until FROM cella.accepted a, today WHERE a.until IS NULL OR a.until >= today.d)
  SELECT CASE
    WHEN EXISTS (SELECT FROM held h WHERE h.alg = accepting.alg) THEN NULL
    ELSE 'this scope accepts no ' || accepting.alg || ' key'
      || coalesce(' after ' || (SELECT to_char(a.until, 'YYYY-MM-DD') FROM cella.accepted a WHERE a.alg = accepting.alg), '')
      || coalesce(': enrol a key in an algorithm it accepts, ' || (SELECT string_agg(h.alg, ' or ' ORDER BY h.alg) FROM held h),
                  ': the operator accepts an algorithm for this scope by cella algorithm accept')
  END;
END;
GRANT EXECUTE ON FUNCTION cella.accepting(text) TO cella_app, cella_guards;

-- Whether the list leaves the scope accepting an algorithm today; each
-- change refuses one that would not.
CREATE FUNCTION cella.accepts_any() RETURNS boolean
LANGUAGE sql STABLE
SET search_path = pg_catalog, pg_temp
RETURN EXISTS (SELECT FROM cella.accepted a WHERE a.until IS NULL OR a.until >= cella.verdict_date());

-- Accepts `alg` through its last day `until`, or with none where it is
-- null, and takes it off the list: the operator's alone, as the
-- database's owner, so no member and no motion reaches it.
CREATE FUNCTION cella.accept(alg text, until date) RETURNS void
LANGUAGE plpgsql
SET search_path = pg_catalog, pg_temp AS $$
BEGIN
  INSERT INTO cella.accepted (alg, until) VALUES (accept.alg, accept.until)
    ON CONFLICT ON CONSTRAINT accepted_pkey DO UPDATE SET until = EXCLUDED.until;
  IF NOT cella.accepts_any() THEN
    RAISE EXCEPTION 'this would leave the scope accepting no algorithm on %: accept one with no last day, or a later one, first', cella.verdict_date();
  END IF;
END
$$;

CREATE FUNCTION cella.refuse(alg text) RETURNS void
LANGUAGE plpgsql
SET search_path = pg_catalog, pg_temp AS $$
BEGIN
  DELETE FROM cella.accepted a WHERE a.alg = refuse.alg;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'this scope accepts no % already: it accepts %', alg,
      coalesce((SELECT string_agg(a.alg, ', ' ORDER BY a.alg) FROM cella.accepted a), 'none');
  END IF;
  IF NOT cella.accepts_any() THEN
    RAISE EXCEPTION 'this would leave the scope accepting no algorithm on %: accept another first', cella.verdict_date();
  END IF;
END
$$;
REVOKE EXECUTE ON FUNCTION cella.accept(text, date), cella.refuse(text), cella.accepts_any() FROM PUBLIC;
