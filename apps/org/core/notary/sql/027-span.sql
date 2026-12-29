-- The notary at 0.17.0: a write commits only rows of the slices its
-- entries span, which the org core names from the folds and
-- registers in `cella.span`. A database made before it is upgraded in
-- place.
ALTER EXTENSION cella UPDATE;

-- The slices entry `n` of `op` may write, by schema: those of its folds,
-- each owner's version in force at `n`, and of every volatile SQL or
-- PL/pgSQL function they call by its schema-qualified name, and those
-- call in turn, as a fold writes only its own slice's schema and
-- another's by the fold that slice publishes of the write its handler
-- called (architecture/commands.md, "Folds"). A stable or immutable function, a
-- read, adds none, and nor do the notary's own schemas or the catalog.
-- The log's first entry, the founding, carries every slice, so it spans
-- every schema `cella.state` lists. The notary calls it at commit, as the
-- transaction's own user.
CREATE FUNCTION cella.spans(op text, n bigint) RETURNS text[]
LANGUAGE sql STABLE SET search_path = pg_catalog, pg_temp
BEGIN ATOMIC
  WITH RECURSIVE called (fn) AS (
    SELECT p.oid
    FROM cella.folds_of(spans.op, spans.n) f
    JOIN pg_namespace s ON s.nspname = f.schema
    JOIN pg_proc p ON p.pronamespace = s.oid AND p.proname = f.name
    UNION
    SELECT q.oid
    FROM called c
    JOIN pg_proc p ON p.oid = c.fn
    CROSS JOIN LATERAL regexp_matches(
      CASE WHEN p.prosqlbody IS NULL THEN p.prosrc ELSE pg_get_functiondef(p.oid) END,
      '([a-z_][a-z0-9_]*)\.([a-z_][a-z0-9_]*)\s*\(', 'g') m
    JOIN pg_namespace t ON t.nspname = m[1]
    JOIN pg_proc q ON q.pronamespace = t.oid AND q.proname = m[2]
    JOIN pg_language l ON l.oid = q.prolang
    WHERE q.prokind = 'f' AND q.provolatile = 'v' AND l.lanname IN ('sql', 'plpgsql')
  )
  SELECT CASE
    WHEN spans.n = 1 THEN
      (SELECT coalesce(array_agg(DISTINCT st.schema ORDER BY st.schema), '{}') FROM cella.state st)
    ELSE
      (SELECT coalesce(array_agg(DISTINCT s.nspname::text ORDER BY s.nspname::text), '{}')
       FROM called c
       JOIN pg_proc p ON p.oid = c.fn
       JOIN pg_namespace s ON s.oid = p.pronamespace
       WHERE s.nspname NOT IN ('cella', 'vault', 'pg_catalog', 'information_schema'))
  END;
END;
REVOKE EXECUTE ON FUNCTION cella.spans(text, bigint) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION cella.spans(text, bigint) TO cella_app;

INSERT INTO cella.span (fn, owner) VALUES ('cella.spans(text, bigint)', 'core')
ON CONFLICT (one) DO UPDATE SET fn = excluded.fn, owner = excluded.owner;
