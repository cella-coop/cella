-- The highest rate of interest the capital earns on a year's surplus, a
-- percent: that of the capital's terms governing the year's last day;
-- where they set none, as terms adopted before the account feat held the
-- rate do not, the work share's terms' governing the year; and 0 where
-- neither does. The rate is an account's clause and the year
-- returns'; neither feat sees both. It reads the work share's terms
-- through returns' published `returns.adopted`.
CREATE FUNCTION account_returns.rate(year integer) RETURNS numeric
LANGUAGE sql STABLE
RETURN coalesce(
  account.interest_for(make_date(rate.year, 12, 31)),
  (SELECT t.interest FROM returns.adopted t WHERE t.id = returns.terms_for(rate.year)),
  0
);
