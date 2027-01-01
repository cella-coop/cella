-- The motions due: each still open whose deadline the verdict date has
-- reached, which the server closes as the scope (index.md, "At its
-- deadline"). It names their ids alone, the oldest deadline first, and
-- reads as its owner, since the scope holds no seat to read them by.
CREATE FUNCTION motion.due() RETURNS TABLE (id text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, pg_temp
BEGIN ATOMIC
  SELECT m.id FROM motion.motion m
  WHERE m.closed IS NULL AND m.deadline <= cella.verdict_date()
  ORDER BY m.deadline, m.proposed, m.id;
END;

COMMENT ON FUNCTION motion.due() IS 'audience: shared by id: the ids alone of the motions still open past their deadline, which the server closes as the scope; an id names no one and says nothing of what the motion decides';
REVOKE EXECUTE ON FUNCTION motion.due() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION motion.due() TO cella_app;
