-- A document's lines, as every feat that bills or is billed counts them:
-- an invoice the coop issues and a bill it receives add up alike. Each
-- rounds to the minor unit by the coop's rounding mode, its jurisdiction
-- record's (022-jurisdiction.sql); the vat library prices a write's lines
-- by them (core/libs/vat/index.md).

-- A line's amount in minor units: its quantity times its unit price.
CREATE FUNCTION cella.line_amount(quantity numeric, unit_price bigint) RETURNS bigint
LANGUAGE sql STABLE PARALLEL SAFE
RETURN cella.round(quantity * unit_price, cella.rounding());

-- The VAT on a line's amount at a rate in percent (5.50). A document's
-- VAT is the sum of its lines', so its VAT by rate adds up to it.
CREATE FUNCTION cella.line_vat(amount bigint, rate numeric) RETURNS bigint
LANGUAGE sql STABLE PARALLEL SAFE
RETURN cella.round(amount * rate / 100, cella.rounding());

GRANT EXECUTE ON FUNCTION cella.line_amount(numeric, bigint), cella.line_vat(bigint, numeric) TO cella_app, cella_guards;
