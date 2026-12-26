-- The legal form the coop's founding names, which a template proposed
-- later must be of: the log's first entry, the founding, keeps it in its
-- form, and no later entry changes it; null where the log holds none. The
-- log's form is its owner's, so it reads as its owner and shares the form
-- alone, which names no one and every member reads on the coop's page.
CREATE FUNCTION motion.founded() RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, pg_temp
BEGIN ATOMIC
  SELECT l.form ->> 'form' FROM cella.log l WHERE l.n = 1;
END;

COMMENT ON FUNCTION motion.founded() IS 'audience: shared: the legal form the coop''s founding names is no one''s to keep from a reader';
REVOKE EXECUTE ON FUNCTION motion.founded() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION motion.founded() TO cella_app;
