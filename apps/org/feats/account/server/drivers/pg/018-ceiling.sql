-- Art. 14's ceiling on the interest the capital earns (loi n° 47-1775):
-- for a general assembly held in a civil year, the average of the TMO's
-- six half-yearly rates of the three civil years before it, plus 2
-- points, drawn from France's data, `shared/models/jurisdictions/fr.ts`,
-- which `cella migrate` writes from the build. Exact decimals, never a
-- float. Where one of the three years is not held it computes no ceiling
-- and names the first missing. Where a law sets the ceiling outright, as
-- California's does (`jurisdictions/us.ts`, at its US-CA level), it is
-- that rate at every assembly; a jurisdiction whose data holds neither
-- gives nothing. It refuses nothing: the rate is the members' to adopt.
CREATE FUNCTION account.ceiling(assembly integer, OUT ceiling numeric, OUT missing integer)
LANGUAGE plpgsql STABLE PARALLEL SAFE AS $$
DECLARE
  tmo jsonb := cella.jurisdiction_data('account') -> 'tmo';
  outright text := cella.jurisdiction_data('account') -> 'ceiling' ->> 'rate';
  held jsonb;
  rates numeric[] := '{}';
  y integer;
BEGIN
  IF outright IS NOT NULL THEN
    ceiling := outright::numeric;
    RETURN;
  END IF;
  IF tmo IS NULL THEN
    RETURN;
  END IF;
  FOR y IN assembly - 3 .. assembly - 1 LOOP
    held := tmo -> y::text;
    IF held IS NULL THEN
      missing := y;
      RETURN;
    END IF;
    rates := rates || (held -> 'first' ->> 'rate')::numeric || (held -> 'second' ->> 'rate')::numeric;
  END LOOP;
  ceiling := (SELECT avg(r) FROM unnest(rates) r) + 2;
END
$$;

GRANT EXECUTE ON FUNCTION account.ceiling(integer) TO cella_app, cella_guards;
