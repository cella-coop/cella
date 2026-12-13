-- Its WHEN reads the distribution's portions and the journal's capital,
-- several records, so the guard is SQL's alone, listed sqlOnly by the
-- driver, server/drivers/pg/rules.ts.

-- returns:distribution:approve — the interest on capital comes to no
-- more than the rate `account_returns.rate` gives its year of the
-- members' capital (loi n° 47-1775 du 10 septembre 1947, art. 14), to the
-- cent below: the capital the journal holds on the day the split is
-- approved, before the shares the work share buys. The rate is the
-- capital's terms' and the capital the journal's, so the guard is the
-- lowest graft's that sees both; returns-transaction's own,
-- returns_transaction.interest, refuses nothing. That the rate is within
-- the law's ceiling is the members' to adopt; the TMO is not known here.
CREATE FUNCTION account_membership_returns_transaction.interest(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN c.interest > c.cap
      THEN c.id || '''s interest on capital of ' || c.interest || ' cents exceeds the ' || c.rate
        || ' % its terms pay on ' || c.capital || ' cents of capital, ' || c.cap || ' cents (loi 47-1775, art. 14)'
  END
  FROM (
    SELECT d.id, returns.share_of(d.id, 'interest') AS interest, r.rate,
           returns_transaction.capital(cella.verdict_date()) AS capital,
           floor(greatest(returns_transaction.capital(cella.verdict_date()), 0) * r.rate / 100)::bigint AS cap
    FROM (SELECT payload ->> 'distribution' AS distribution) x
    JOIN returns.distribution d ON d.id = x.distribution
    CROSS JOIN LATERAL (SELECT account_returns.rate(d.year) AS rate) r
  ) c;
END;

INSERT INTO cella.guard (op, fn, owner) VALUES
  ('returns:distribution:approve', 'account_membership_returns_transaction.interest(jsonb)', 'account-membership-returns-transaction');
