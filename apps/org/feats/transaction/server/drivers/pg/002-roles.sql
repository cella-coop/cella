-- Account roles (architecture/locales.md, "Account roles"): a posting names a
-- role, never a code, and the code is the jurisdiction's, from the
-- journal's jurisdiction data, `shared/models/jurisdictions/<code>.ts`, which
-- `cella migrate` writes from the build. A role the data does not map is
-- refused by name, never guessed.
CREATE FUNCTION transaction.code(role text) RETURNS text
LANGUAGE plpgsql STABLE PARALLEL SAFE AS $$
DECLARE
  held text := cella.jurisdiction_data('transaction') -> 'codes' ->> role;
BEGIN
  IF held IS NULL THEN
    RAISE EXCEPTION 'the jurisdiction''s chart maps no account to the role %: give it a code in transaction''s shared/models/jurisdictions', role;
  END IF;
  RETURN held;
END
$$;

GRANT EXECUTE ON FUNCTION transaction.code(text) TO cella_app, cella_guards;
