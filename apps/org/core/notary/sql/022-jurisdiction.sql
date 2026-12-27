-- The coop's jurisdiction record (architecture/locales.md, "The jurisdiction
-- record"): the law its incorporation answers to, a hierarchy of a
-- country, a state or province within it and a locality within that,
-- with its base currency, its fiscal year and the mode it rounds money
-- by. It sits in `cella`, beside the currencies, since every feat's SQL
-- may read `cella.*` and every document's currency defaults to its base.
-- It is a build input, no state: `cella migrate` writes its one row once,
-- from the record `cella registry` makes of the coop's `app.toml`, so no
-- entry carries it and a fold's database holds the same.

-- Rounding by a named mode (architecture/locales.md, "Money"): every rounding of
-- money to a whole minor unit names its mode, and the coop's is its
-- jurisdiction record's, never an implicit `round()`. The modes:
-- `half-away-from-zero`, a half going away from zero, as `round()`
-- rounds a numeric (2.5 to 3, -2.5 to -3); `half-even`, a half going to
-- its even neighbour (2.5 to 2, 3.5 to 4); `toward-zero`, any fraction
-- dropped; `away-from-zero`, any fraction going away from zero.
CREATE FUNCTION cella.rounding_modes() RETURNS text[]
LANGUAGE sql IMMUTABLE PARALLEL SAFE
RETURN ARRAY['half-away-from-zero', 'half-even', 'toward-zero', 'away-from-zero'];

-- `x` to a whole number by `mode`; a mode not among them is refused. It
-- names the modes again, not by `cella.rounding_modes()`, so the
-- analytics role, which has no use of `cella`, may call it from a view.
CREATE FUNCTION cella.round(x numeric, mode text) RETURNS bigint
LANGUAGE plpgsql IMMUTABLE STRICT PARALLEL SAFE AS $$
BEGIN
  IF mode NOT IN ('half-away-from-zero', 'half-even', 'toward-zero', 'away-from-zero') THEN
    RAISE EXCEPTION 'no rounding mode %: name one of half-away-from-zero, half-even, toward-zero, away-from-zero', mode;
  END IF;
  RETURN CASE mode
    WHEN 'half-away-from-zero' THEN round(x)
    WHEN 'half-even' THEN
      CASE WHEN abs(x - trunc(x)) = 0.5 THEN trunc(x) + CASE WHEN mod(trunc(x), 2) = 0 THEN 0 ELSE sign(x) END ELSE round(x) END
    WHEN 'toward-zero' THEN trunc(x)
    ELSE sign(x) * ceil(abs(x))
  END::bigint;
END
$$;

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
  -- The mode its money is rounded by to a whole minor unit.
  rounding text NOT NULL DEFAULT 'half-away-from-zero' CHECK (rounding = ANY (cella.rounding_modes())),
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

-- The mode the coop rounds its money by, its record's, read as its
-- owner as the base is.
CREATE FUNCTION cella.rounding() RETURNS text
LANGUAGE sql STABLE PARALLEL SAFE SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
RETURN (SELECT j.rounding FROM cella.jurisdiction j);

GRANT EXECUTE ON FUNCTION cella.base(), cella.fiscal_year(date), cella.rounding(), cella.round(numeric, text), cella.rounding_modes() TO cella_app, cella_guards;

-- Each installed slice's data for the coop's jurisdiction (architecture/locales.md,
-- "Jurisdictions in the feats"): a JSON object in the shape the slice's
-- models declare, from its `models/jurisdictions/<code>.ts`. It is a build
-- input, as the record is: `cella migrate` writes every row in each run,
-- from what `cella registry` made of the build's slices, so a database
-- holds the data of the build that last migrated it.
CREATE TABLE cella.jurisdiction_data (
  slice text PRIMARY KEY CHECK (slice ~ '^[a-z]+(-[a-z]+)*$'),
  data jsonb NOT NULL CHECK (jsonb_typeof(data) = 'object')
);
REVOKE ALL ON cella.jurisdiction_data FROM PUBLIC;
GRANT SELECT ON cella.jurisdiction_data TO PUBLIC;

-- A slice's data, which its SQL reads its own from; a slice the build
-- holds none for is refused, never read as empty. Read as its owner, as
-- the base is.
CREATE FUNCTION cella.jurisdiction_data(slice text) RETURNS jsonb
LANGUAGE plpgsql STABLE PARALLEL SAFE SECURITY DEFINER
SET search_path = pg_catalog, pg_temp AS $$
DECLARE
  held jsonb;
BEGIN
  SELECT d.data INTO held FROM cella.jurisdiction_data d WHERE d.slice = jurisdiction_data.slice;
  IF held IS NULL THEN
    RAISE EXCEPTION 'the build holds no jurisdiction data for %: give it a models/jurisdictions/<code>.ts for the coop''s country and run cella registry and cella migrate', slice;
  END IF;
  RETURN held;
END
$$;

GRANT EXECUTE ON FUNCTION cella.jurisdiction_data(text) TO cella_app, cella_guards;
