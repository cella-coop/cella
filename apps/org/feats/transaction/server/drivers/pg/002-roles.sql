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

-- Each levy's accounts (the VAT library's levies; architecture/locales.md,
-- "Account roles"): what a sale collects of it, `collected`, and what a
-- purchase paid of it, owed back, `deductible`, each by its code. The
-- VAT's, every jurisdiction's first levy, `vat`, are the roles
-- `vat-collected` and `vat-deductible`; each levy the jurisdiction stacks
-- on it names its own in the journal's data, `taxes`, and one no credit
-- recovers names no `deductible`, so it has none here.
CREATE FUNCTION transaction.levies()
RETURNS TABLE (levy text, kind text, code text)
LANGUAGE sql STABLE PARALLEL SAFE
BEGIN ATOMIC
  SELECT 'vat', 'collected', transaction.code('vat-collected')
  UNION ALL
  SELECT 'vat', 'deductible', transaction.code('vat-deductible')
  UNION ALL
  SELECT t.key, k.kind, t.value ->> k.kind
  FROM jsonb_each(coalesce(cella.jurisdiction_data('transaction') -> 'taxes', '{}')) t
  CROSS JOIN (VALUES ('collected'), ('deductible')) k (kind)
  WHERE t.value ->> k.kind IS NOT NULL;
END;

-- The code a levy's sale or purchase posts to, `collected` or
-- `deductible`, as `transaction.levies` maps it; NULL for what a purchase
-- paid of a levy that names no `deductible`, which no credit recovers, so
-- the purchase carries it as its cost. A levy the data maps no
-- `collected` for is refused by name, never guessed.
CREATE FUNCTION transaction.levy_code(levy text, kind text) RETURNS text
LANGUAGE plpgsql STABLE PARALLEL SAFE AS $$
DECLARE
  held text;
BEGIN
  IF kind NOT IN ('collected', 'deductible') THEN
    RAISE EXCEPTION 'a levy posts what a sale collects, collected, or what a purchase paid, deductible, not %', kind;
  END IF;
  IF NOT EXISTS (SELECT FROM transaction.levies() l WHERE l.levy = levy_code.levy AND l.kind = 'collected') THEN
    RAISE EXCEPTION 'the jurisdiction''s chart maps no account to the levy %: give it its accounts in transaction''s shared/models/jurisdictions, taxes', levy;
  END IF;
  SELECT l.code INTO held FROM transaction.levies() l WHERE l.levy = levy_code.levy AND l.kind = levy_code.kind;
  RETURN held;
END
$$;

GRANT EXECUTE ON FUNCTION transaction.levies(), transaction.levy_code(text, text) TO cella_app, cella_guards;
