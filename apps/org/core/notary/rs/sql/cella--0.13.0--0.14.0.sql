-- cella 0.13.0 to 0.14.0: money carries its currency. An amount is in
-- the minor units of its document's currency, its type's text those minor
-- units; the currencies and their exponents are a table the notary holds
-- (`cella.currency`), which `cella.parse`, `cella.decimal` and
-- `cella.to_numeric` read. `cella.cents()` is `cella.minor()`: a guard
-- whose body is SQL-standard holds it by its oid, so it is renamed and
-- rebound in place to the library's new symbol, never dropped. The cast
-- of an amount to numeric divided by a hundred, which no currency but one
-- of two minor digits reads right, is gone; `cella.amount(bigint)` keeps
-- its argument's 0.13 name, `cents`, which only a fresh install names
-- `minor`. `ALTER EXTENSION cella UPDATE` runs it, with the 0.14.0
-- library loaded.

ALTER FUNCTION cella.cents(cella.amount) RENAME TO minor;
CREATE OR REPLACE FUNCTION cella.minor(a cella.amount) RETURNS bigint
IMMUTABLE STRICT PARALLEL SAFE
LANGUAGE c
AS 'MODULE_PATHNAME', 'minor_wrapper';

CREATE FUNCTION cella.parse_minor(typed text, places smallint) RETURNS bigint
IMMUTABLE STRICT PARALLEL SAFE
LANGUAGE c
AS 'MODULE_PATHNAME', 'parse_minor_wrapper';
CREATE FUNCTION cella.decimal_minor(minor bigint, places smallint) RETURNS text
IMMUTABLE STRICT PARALLEL SAFE
LANGUAGE c
AS 'MODULE_PATHNAME', 'decimal_minor_wrapper';

DROP CAST (cella.amount AS numeric);
DROP FUNCTION cella.to_numeric(cella.amount);

CREATE TABLE cella.currency (
    code char(3) PRIMARY KEY CHECK (code ~ '^[A-Z]{3}$'),
    exponent smallint NOT NULL CHECK (exponent BETWEEN 0 AND 4)
);
INSERT INTO cella.currency (code, exponent)
SELECT c, 2 FROM unnest(ARRAY[
    'AED','AFN','ALL','AMD','AOA','ARS','AUD','AWG','AZN','BAM','BBD','BDT','BGN','BMD','BND','BOB',
    'BRL','BSD','BTN','BWP','BYN','BZD','CAD','CDF','CHF','CNY','COP','CRC','CUP','CVE','CZK','DKK',
    'DOP','DZD','EGP','ERN','ETB','EUR','FJD','FKP','GBP','GEL','GHS','GIP','GMD','GTQ','GYD','HKD',
    'HNL','HTG','HUF','IDR','ILS','INR','IRR','JMD','KES','KGS','KHR','KPW','KYD','KZT','LAK','LBP',
    'LKR','LRD','LSL','MAD','MDL','MGA','MKD','MMK','MNT','MOP','MRU','MUR','MVR','MWK','MXN','MYR',
    'MZN','NAD','NGN','NIO','NOK','NPR','NZD','PAB','PEN','PGK','PHP','PKR','PLN','QAR','RON','RSD',
    'RUB','SAR','SBD','SCR','SDG','SEK','SGD','SHP','SLE','SOS','SRD','SSP','STN','SVC','SYP','SZL',
    'THB','TJS','TMT','TOP','TRY','TTD','TWD','TZS','UAH','USD','UYU','UZS','VES','WST','XCD','XCG',
    'YER','ZAR','ZMW','ZWG']) c
UNION ALL
SELECT c, 0 FROM unnest(ARRAY[
    'BIF','CLP','DJF','GNF','ISK','JPY','KMF','KRW','PYG','RWF','UGX','VND','VUV','XAF','XOF','XPF']) c
UNION ALL
SELECT c, 3 FROM unnest(ARRAY['BHD','IQD','JOD','KWD','LYD','OMR','TND']) c
UNION ALL
SELECT c, 4 FROM unnest(ARRAY['CLF','UYW']) c;
REVOKE ALL ON cella.currency FROM PUBLIC;
GRANT SELECT ON cella.currency TO PUBLIC;

-- A currency's exponent; refused for a code the table does not hold.
CREATE FUNCTION cella.exponent(currency text) RETURNS smallint
LANGUAGE plpgsql STABLE PARALLEL SAFE SET search_path = pg_catalog, pg_temp AS $$
DECLARE
  e smallint;
BEGIN
  SELECT c.exponent INTO e FROM cella.currency c WHERE c.code = exponent.currency;
  IF e IS NULL THEN
    RAISE EXCEPTION 'cella: % is no currency ISO 4217 names; write its three-letter code, such as EUR', currency
      USING ERRCODE = 'data_exception';
  END IF;
  RETURN e;
END
$$;

-- A decimal string in a currency, `12.50` in EUR, as signed minor units,
-- refused past the currency's minor digits, never rounded; and minor units
-- back as the decimal.
CREATE FUNCTION cella.parse(typed text, currency text) RETURNS bigint
    STABLE PARALLEL SAFE LANGUAGE sql
    RETURN cella.parse_minor(typed, cella.exponent(currency));
CREATE FUNCTION cella.decimal(minor bigint, currency text) RETURNS text
    STABLE PARALLEL SAFE LANGUAGE sql
    RETURN cella.decimal_minor(minor, cella.exponent(currency));

-- An amount's value in its currency's major units, exact: 1250 in EUR is
-- 12.50, in ISK 1250.
CREATE FUNCTION cella.to_numeric(a cella.amount, currency text) RETURNS numeric
    STABLE PARALLEL SAFE LANGUAGE sql
    RETURN round(cella.minor(a)::numeric / (10::numeric ^ cella.exponent(currency)), cella.exponent(currency));
