-- Imports (index.md, "Imports"): the importer's registry, the imports the
-- notary opened, one per key, and `cella.open_import`, which opens the
-- batch an import key's mandate covers and retires the key. The mandate
-- is the circles'; the notary knows it only by the importer it asks.

-- The one function that says which batch mandate names an import key,
-- `(key bytea) → (mandate bigint, actor text, source text, slices
-- text[])`, `STABLE`, registered by the migration of the feat that holds
-- mandates, as the keyring is by the feat that holds devices.
CREATE TABLE cella.importer (
  fn regprocedure NOT NULL,
  owner text NOT NULL
);
CREATE UNIQUE INDEX importer_one ON cella.importer ((true));

-- Every import the notary opened: the key that signs its batch, which it
-- retires, the batch mandate it opened under, its actor, the grantee the
-- key acts for, its source and the slices it writes, and the verdict date
-- it opened. One per key, so a second batch under a key is refused.
CREATE TABLE cella.import (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  key bytea NOT NULL UNIQUE,
  mandate bigint NOT NULL,
  actor text NOT NULL,
  source text NOT NULL,
  slices text[] NOT NULL CHECK (cardinality(slices) > 0),
  opened date NOT NULL
);

REVOKE ALL ON cella.importer, cella.import FROM PUBLIC;
GRANT SELECT ON cella.importer, cella.import TO PUBLIC;

-- Opens the batch import key `key` signs, from `source` into `slices`,
-- and retires the key: the importer gives the batch mandate standing on
-- the verdict date that names it, and the source and the slices must be
-- its own. Refuses (SQLSTATE 09000) a key no standing batch mandate
-- names, another source, a slice it does not name, and a key an import
-- already spent, naming that import. Returns the import's id.
CREATE FUNCTION cella.open_import(key bytea, source text, slices text[]) RETURNS bigint
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = pg_catalog, pg_temp AS $$
#variable_conflict use_column
DECLARE
  call text;
  m record;
  spent bigint;
  extra text;
  made bigint;
  hex text := encode(open_import.key, 'hex');
BEGIN
  SELECT format('SELECT r.mandate, r.actor, r.source, r.slices FROM %I.%I($1) r', n.nspname, p.proname) INTO call
  FROM cella.importer i
  JOIN pg_proc p ON p.oid = i.fn
  JOIN pg_namespace n ON n.oid = p.pronamespace;
  IF call IS NULL THEN
    RAISE EXCEPTION 'no importer is registered, so no import key holds a batch mandate'
      USING ERRCODE = 'triggered_action_exception';
  END IF;
  SELECT i.id INTO spent FROM cella.import i WHERE i.key = open_import.key;
  IF spent IS NOT NULL THEN
    RAISE EXCEPTION 'import key % is retired: import % opened its batch, and a key opens one; another batch needs a key of its own, granted by motion',
      hex, spent USING ERRCODE = 'triggered_action_exception';
  END IF;
  EXECUTE call INTO m USING open_import.key;
  IF m.mandate IS NULL THEN
    RAISE EXCEPTION 'no batch mandate standing on % names import key %: a motion grants one, a mandate for import marking the key, its source and its slices',
      to_char(cella.verdict_date(), 'YYYY-MM-DD'), hex USING ERRCODE = 'triggered_action_exception';
  END IF;
  IF open_import.source IS NULL OR btrim(open_import.source) <> m.source THEN
    RAISE EXCEPTION 'import key % is granted the batch from %, not from %', hex, m.source, coalesce(open_import.source, 'none')
      USING ERRCODE = 'triggered_action_exception';
  END IF;
  IF coalesce(cardinality(open_import.slices), 0) = 0 THEN
    RAISE EXCEPTION 'an import writes at least one of the slices its mandate names, %', array_to_string(m.slices, ', ')
      USING ERRCODE = 'triggered_action_exception';
  END IF;
  SELECT x INTO extra FROM unnest(open_import.slices) x WHERE x IS NULL OR NOT x = ANY (m.slices) ORDER BY x NULLS FIRST LIMIT 1;
  IF FOUND THEN
    RAISE EXCEPTION 'import key % may write %, the slices its mandate names, not %', hex, array_to_string(m.slices, ', '), coalesce(extra, 'none')
      USING ERRCODE = 'triggered_action_exception';
  END IF;
  INSERT INTO cella.import (key, mandate, actor, source, slices, opened)
  VALUES (open_import.key, m.mandate, m.actor, m.source, open_import.slices, cella.verdict_date())
  ON CONFLICT (key) DO NOTHING
  RETURNING id INTO made;
  IF made IS NULL THEN
    RAISE EXCEPTION 'import key % is retired: another import opened its batch first, and a key opens one', hex
      USING ERRCODE = 'triggered_action_exception';
  END IF;
  RETURN made;
END
$$;

REVOKE EXECUTE ON FUNCTION cella.open_import(bytea, text, text[]) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION cella.open_import(bytea, text, text[]) TO cella_app;
