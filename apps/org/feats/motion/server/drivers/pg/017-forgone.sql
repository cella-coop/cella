-- The reason of each effect a motion's close forgoes, for whoever reads
-- the motion: every forgone entry after its close's own and before the
-- next decision's, since a write's entries are consecutive, with the
-- reason its form keeps. A forgone entry is the notary's record that an
-- effect was refused, its form that reason alone, which names no one, and
-- no slice's handler makes it, so no slice keeps it in its rows. The log's
-- form is its owner's, so it reads as its owner, and opens a reason only
-- where the motion's own reading rule lets the reader read the motion,
-- never through `cella.disclosed`.
CREATE FUNCTION motion.forgone(ref text) RETURNS TABLE (entry bigint, reason text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, pg_temp
BEGIN ATOMIC
  WITH closing AS (
    SELECT c.n FROM motion.motion d JOIN cella.log c ON c.receipt = d.cutoff AND c.op = 'motion:motion:close'
    WHERE d.id = ref AND ((SELECT circle.whole()) OR d.circle = ANY ((SELECT circle.reads('{motion}'))::text[]))
  ), next AS (
    SELECT min(x.n) AS n FROM cella.log x, closing WHERE x.n > closing.n AND x.receipt IS NOT NULL
  )
  SELECT l.n, l.form ->> 'reason'
  FROM cella.log l, closing, next
  WHERE l.n > closing.n AND (next.n IS NULL OR l.n < next.n) AND NOT l.settled
  ORDER BY l.n;
END;

COMMENT ON FUNCTION motion.forgone(text) IS 'audience: shared by ref: the reasons of a motion''s forgone effects, for whoever reads the motion';
REVOKE EXECUTE ON FUNCTION motion.forgone(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION motion.forgone(text) TO cella_app;
