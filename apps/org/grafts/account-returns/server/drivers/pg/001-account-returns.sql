CREATE SCHEMA account_returns;

-- returns:distribution:approve — a year's surplus is approved once
-- every period of its year is closed: the books it was drawn from no
-- longer change. The period is an account's and the distribution
-- returns'; neither feat sees both. It reads them through their
-- published queries, `returns.booked` and `account.months`, which the
-- guards role reads whole.
CREATE FUNCTION account_returns.closed(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT d.year || ' has a period still open: ' || min(p.month)
  FROM (SELECT payload ->> 'distribution' AS distribution) x
  JOIN returns.booked d ON d.id = x.distribution
  JOIN account.months p ON p.month LIKE d.year || '-%' AND p.closed IS NULL
  GROUP BY d.year;
END;

INSERT INTO cella.guard (op, fn, owner) VALUES ('returns:distribution:approve', 'account_returns.closed(jsonb)', 'account-returns');

GRANT USAGE ON SCHEMA account_returns TO cella_app, cella_guards;
