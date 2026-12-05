-- Account roles (architecture.md, "Account roles"): the code of each
-- account the chart keeps by role, the parent of members' capital
-- accounts among them, is the jurisdiction's, from the chart's jurisdiction
-- data, `core/ts/shared/models/jurisdictions/<code>.ts`, which `cella migrate` writes
-- from the build. A role the data does not map is refused by name.
CREATE FUNCTION account.code(role text) RETURNS text
LANGUAGE plpgsql STABLE PARALLEL SAFE AS $$
DECLARE
  held text := cella.jurisdiction_data('account') -> 'codes' ->> role;
BEGIN
  IF held IS NULL THEN
    RAISE EXCEPTION 'the jurisdiction''s chart maps no account to the role %: give it a code in account''s shared/models/jurisdictions', role;
  END IF;
  RETURN held;
END
$$;

GRANT EXECUTE ON FUNCTION account.code(text) TO cella_app, cella_guards;
