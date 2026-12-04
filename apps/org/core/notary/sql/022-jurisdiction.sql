-- The coop's jurisdiction record (architecture.md, "The jurisdiction
-- record"): the law its incorporation answers to, a hierarchy of a
-- country, a state or province within it and a locality within that,
-- with its base currency and its fiscal year. It sits in `cella`, beside
-- the currencies, since every feat's SQL may read `cella.*` and every
-- document's currency defaults to its base. It is a build input, no
-- state: `cella migrate` writes its one row from the coop's `app.toml`,
-- as it writes the catalogue, so no entry carries it and a fold's
-- database holds the same.
CREATE TABLE cella.jurisdiction (
  one boolean PRIMARY KEY DEFAULT true CHECK (one),
  -- ISO 3166-1 alpha-2: `FR`.
  country char(2) NOT NULL CHECK (country ~ '^[A-Z]{2}$'),
  -- A state or province by its ISO 3166-2 code, within the country:
  -- `US-CA`, `CA-QC`.
  subdivision text CHECK (subdivision ~ '^[A-Z]{2}-[A-Z0-9]{1,3}$' AND left(subdivision, 2) = country),
  -- A locality by the name its law gives it, within the subdivision
  -- where there is one: a city, a county, a commune.
  locality text CHECK (locality <> ''),
  currency char(3) NOT NULL REFERENCES cella.currency (code),
  -- The fiscal year starts on this month and day, every year: 1 January
  -- for a calendar year. A year starting on 29 February has no start in
  -- most years, so it is refused.
  fiscal_month smallint NOT NULL DEFAULT 1,
  fiscal_day smallint NOT NULL DEFAULT 1,
  CHECK (fiscal_month BETWEEN 1 AND 12 AND fiscal_day >= 1
         AND fiscal_day <= extract(day FROM make_date(2001, fiscal_month, 1) + interval '1 month - 1 day'))
);
REVOKE ALL ON cella.jurisdiction FROM PUBLIC;
GRANT SELECT ON cella.jurisdiction TO PUBLIC;

-- The coop's base currency, which a document carries unless it says
-- otherwise: its jurisdiction record's. A database whose record
-- `cella migrate` has not written refuses to name one, never guessing.
-- It reads the record as its owner, so a view the analytics role reads,
-- which has no use of `cella`, may call it.
CREATE FUNCTION cella.base() RETURNS char(3)
LANGUAGE plpgsql STABLE PARALLEL SAFE SECURITY DEFINER
SET search_path = pg_catalog, pg_temp AS $$
DECLARE
  code char(3);
BEGIN
  SELECT j.currency INTO code FROM cella.jurisdiction j;
  IF code IS NULL THEN
    RAISE EXCEPTION 'the coop has no jurisdiction record, so no base currency: name its [jurisdiction] in app.toml and run cella migrate';
  END IF;
  RETURN code;
END
$$;

-- The fiscal year a day falls in, from the day it starts to the day the
-- next starts: 2026-01-01 to 2027-01-01 for a calendar year, read as
-- its owner as the base is.
CREATE FUNCTION cella.fiscal_year(day date) RETURNS daterange
LANGUAGE sql STABLE PARALLEL SAFE SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
RETURN (
  SELECT daterange(s, (s + interval '1 year')::date)
  FROM cella.jurisdiction j,
       LATERAL (SELECT make_date(extract(year FROM day)::int, j.fiscal_month, j.fiscal_day) AS this) t,
       LATERAL (SELECT CASE WHEN day >= t.this THEN t.this ELSE (t.this - interval '1 year')::date END AS s) u
);

GRANT EXECUTE ON FUNCTION cella.base(), cella.fiscal_year(date) TO cella_app, cella_guards;
