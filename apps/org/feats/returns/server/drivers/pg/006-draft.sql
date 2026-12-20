-- Drafting by a write what the assembly's approval acts on: a year's
-- distribution of its surplus. A draft is a register: drafting the same
-- year again replaces it, the latest standing, until it is approved,
-- after which it never changes (`stays_approved`, `share_fixed`).

-- Its guard's WHENs are returns' rules,
-- shared/models/rules.ts, compiled by its driver, but those it
-- marks sqlOnly, and its THENs their words, its reason and its fix
-- with the values it read; _tests/conformance.test.ts holds them equal.

-- returns:distribution:draft — the write drafted the year's split as
-- its request says, not yet approved: a surplus, which an amount holds
-- as more than nothing, its shares' percents adding up to the whole of
-- it, and the basis of the terms governing the year, which it must have. Whether the split honours the law's floors is
-- judged when the assembly approves it (`returns.splits`).
CREATE FUNCTION returns.drafts(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN d.id IS NULL THEN 'no distribution for ' || coalesce(x.year::text, 'none') || '. Name a year the coop drafted a distribution for.'
    WHEN d.approved IS NOT NULL THEN coalesce(d.id::text, 'none') || ' was approved on ' || coalesce(d.approved::text, 'none') || '. Draft a year not yet approved.'
    WHEN cella.minor(d.surplus) IS DISTINCT FROM x.surplus
      THEN coalesce(d.id::text, 'none') || ' was not drafted by this write. Draft the surplus the payload names.'
    WHEN returns.terms_for(d.year) IS NULL
      THEN coalesce(x.year::text, 'none') || ' has no adopted terms dividing its work share. Adopt terms by motion first.'
    WHEN (SELECT coalesce(sum(s.percent), 0) FROM returns.share s WHERE s.distribution = d.id) <> 100
      THEN coalesce(d.id::text, 'none') || '''s shares make '
        || coalesce((SELECT coalesce(sum(s.percent), 0) FROM returns.share s WHERE s.distribution = d.id)::text, 'none')
        || ' % of its surplus, not 100 %. Split the whole surplus, 100 %.'
  END
  FROM (SELECT (payload ->> 'year')::integer AS year, (payload ->> 'surplus')::bigint AS surplus) x
  LEFT JOIN returns.distribution d ON d.year = x.year;
END;

INSERT INTO cella.guard (op, fn, owner) VALUES
  ('returns:distribution:draft', 'returns.drafts(jsonb)', 'returns');

-- Drafting is the books' keeper's, as distributing is: finance prepares
-- what the assembly decides.
INSERT INTO cella.power (op, power, amount, owner) VALUES
  ('returns:distribution:draft', 'distribute-surplus', NULL, 'returns');

GRANT INSERT ON returns.distribution TO cella_app;
GRANT UPDATE (surplus, basis) ON returns.distribution TO cella_app;
GRANT INSERT, DELETE ON returns.share TO cella_app;
