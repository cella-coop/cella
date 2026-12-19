CREATE SCHEMA account_returns;

-- returns:distribution:approve — a year's surplus is approved once
-- every period of its year is closed: the books it was drawn from no
-- longer change. The period is an account's and the distribution
-- returns'; neither feat sees both. It reads them through their
-- published queries, `returns.booked` and `account.months`, which the
-- guards role reads whole. Its one WHEN is its rule's,
-- shared/models/rules.ts, which it marks sqlOnly;
-- _tests/conformance.test.ts holds its THEN the rule's words.
CREATE FUNCTION account_returns.closed(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN p.month IS NOT NULL
      THEN coalesce(d.year::text, 'none') || ' has a period still open: ' || coalesce(p.month::text, 'none') || '. Close every period of the year before approving its surplus.'
  END
  FROM (SELECT payload ->> 'distribution' AS distribution) x
  LEFT JOIN returns.booked d ON d.id = x.distribution
  LEFT JOIN LATERAL (
    SELECT min(q.month) AS month FROM account.months q WHERE q.month LIKE d.year || '-%' AND q.closed IS NULL
  ) p ON true;
END;

INSERT INTO cella.guard (op, fn, owner) VALUES ('returns:distribution:approve', 'account_returns.closed(jsonb)', 'account-returns');

GRANT USAGE ON SCHEMA account_returns TO cella_app, cella_guards;
