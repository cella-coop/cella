-- Change flags (architecture/flags.md, "Flags"): a change inside a feat, not
-- yet whole, sits behind a flag the feat declares in its `feat.toml`,
-- `flags = ["…"]`, and the operator turns it on for one scope. A scope is
-- its database, so its flags are rows here, beside the jurisdiction
-- record, never in core's tables, which hold the coarse flags a coop
-- sets by motion. No entry carries them, since a change flag governs no
-- one's rights: `cella migrate` writes a row, off, for each flag the
-- build's feats declare and drops one no feat declares any longer, its
-- setting with it, and only the operator, as the database's owner,
-- turns one on or off (`cella flag on|off`, by `cella.turn`).
CREATE TABLE cella.flag (
  feat text NOT NULL CHECK (feat ~ '^[a-z]+$'),
  name text NOT NULL CHECK (name ~ '^[a-z]+(-[a-z]+)*$'),
  "on" boolean NOT NULL DEFAULT false,
  PRIMARY KEY (feat, name)
);
REVOKE ALL ON cella.flag FROM PUBLIC;
GRANT SELECT ON cella.flag TO PUBLIC;

-- Whether this scope turned the feat's flag on; a flag the build does
-- not declare is refused, never read as off, so a reader naming one
-- that is gone or misspelt fails where it runs.
CREATE FUNCTION cella.flagged(feat text, name text) RETURNS boolean
LANGUAGE plpgsql STABLE PARALLEL SAFE
SET search_path = pg_catalog, pg_temp AS $$
DECLARE
  held boolean;
BEGIN
  SELECT f."on" INTO held FROM cella.flag f WHERE f.feat = flagged.feat AND f.name = flagged.name;
  IF held IS NULL THEN
    RAISE EXCEPTION 'no flag % of %: declare it in its feat.toml, flags = ["%"], and run cella migrate', name, feat, name;
  END IF;
  RETURN held;
END
$$;

-- Each flag the build declares, `<feat>.<name>`, and whether this scope
-- turned it on, as the shell hands them to the client.
CREATE FUNCTION cella.flags() RETURNS jsonb
LANGUAGE sql STABLE PARALLEL SAFE
SET search_path = pg_catalog, pg_temp
RETURN (SELECT coalesce(jsonb_object_agg(f.feat || '.' || f.name, f."on"), '{}') FROM cella.flag f);

GRANT EXECUTE ON FUNCTION cella.flagged(text, text), cella.flags() TO cella_app, cella_guards;

-- Turns a declared flag on or off for this scope: the operator's alone,
-- as the database's owner, so no member and no motion reaches it.
CREATE FUNCTION cella.turn(feat text, name text, "on" boolean) RETURNS void
LANGUAGE plpgsql
SET search_path = pg_catalog, pg_temp AS $$
BEGIN
  UPDATE cella.flag f SET "on" = turn."on" WHERE f.feat = turn.feat AND f.name = turn.name;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'no flag % of %: the build declares %', name, feat,
      coalesce((SELECT string_agg(f.feat || ' ' || f.name, ', ' ORDER BY f.feat, f.name) FROM cella.flag f), 'none');
  END IF;
END
$$;
REVOKE EXECUTE ON FUNCTION cella.turn(text, text, boolean) FROM PUBLIC;
