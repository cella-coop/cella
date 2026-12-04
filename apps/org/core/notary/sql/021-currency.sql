-- The notary at 0.14.0: an amount in the minor units of its document's
-- currency, and the currencies and their exponents, `cella.currency`,
-- which every decimal is read and written by. A database made before it
-- is upgraded in place.
ALTER EXTENSION cella UPDATE;

-- An amount as a reason or a label writes it, the decimal its currency's
-- exponent places and the currency's code: `3200.00 EUR`, `5000 ISK`.
CREATE FUNCTION cella.money(minor bigint, currency text) RETURNS text
LANGUAGE sql STABLE PARALLEL SAFE
RETURN cella.decimal(minor, currency) || ' ' || currency;

GRANT EXECUTE ON FUNCTION cella.money(bigint, text) TO cella_app, cella_guards;
