-- The highest rate of interest the capital earns on a year's surplus, a
-- percent: the capital's terms' on the year's last day, the latest that
-- set one; for a year no capital terms set one, as none adopted before
-- the account feat held the rate do, the work share's terms' governing
-- the year; and 0 where neither governs it. The rate is an account's
-- clause and the year patronage's; neither feat sees both.
CREATE FUNCTION account_patronage.rate(year integer) RETURNS numeric
LANGUAGE sql STABLE
RETURN coalesce(
  account.interest_for(make_date(rate.year, 12, 31)),
  (SELECT t.interest FROM patronage.terms t WHERE t.id = patronage.terms_for(rate.year)),
  0
);
