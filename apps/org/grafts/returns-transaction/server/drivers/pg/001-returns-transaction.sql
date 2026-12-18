CREATE SCHEMA returns_transaction;

-- A distribution posts its split, each role to its code in the
-- jurisdiction's chart (`transaction.code`): the year's result
-- (`result`, 120 in France) debited by the surplus, and each share
-- credited to where it goes: the work share to what the workers are owed
-- (`work-share`, 424), the legal reserve (`legal-reserve`, 1061), the
-- development fund, an indivisible reserve (`reserves`, 1068), and the
-- interest on capital to what the members are owed (`interest-due`, 457).
-- A link, no record of its own: it keeps no circle and reads where
-- its distribution and its entry both read, by core's policy ends.
-- Its functions read the returns feat and the journal through their
-- published queries, `returns.booked`, `returns.split`,
-- `transaction.entries` and `transaction.lines`, as their reader reads
-- them; its guards read the journal through its guard queries,
-- `transaction.journal_entries` and `transaction.journal_lines`.
CREATE TABLE returns_transaction.distribution (
  distribution text PRIMARY KEY,
  entry text NOT NULL UNIQUE
);
COMMENT ON TABLE returns_transaction.distribution IS 'link: distribution = returns.distribution.id, entry = transaction.entry.id';

CREATE FUNCTION returns_transaction.lines(ref text)
RETURNS TABLE (account text, side text, cents bigint)
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT transaction.code('result'), 'debit', cella.minor(d.surplus) FROM returns.booked d WHERE d.id = ref
  UNION ALL
  SELECT transaction.code(CASE s.kind WHEN 'work' THEN 'work-share' WHEN 'legal' THEN 'legal-reserve' WHEN 'development' THEN 'reserves' ELSE 'interest-due' END),
         'credit', cella.minor(s.amount)
  FROM returns.split s WHERE s.distribution = ref;
END;

-- The members' capital, every account whose code begins with the
-- `capital` role's (101 in France), on a day: what the journal credited
-- them up to it, less what it debited.
CREATE FUNCTION returns_transaction.capital(day date) RETURNS bigint
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT coalesce(sum(CASE l.side WHEN 'credit' THEN cella.minor(l.amount) ELSE -cella.minor(l.amount) END), 0)
  FROM transaction.lines l
  JOIN transaction.entries e ON e.id = l.entry
  WHERE l.account LIKE transaction.code('capital') || '%' AND e.date <= capital.day;
END;

-- The highest the members' capital ever reached, on any day the journal
-- moved it.
CREATE FUNCTION returns_transaction.highest() RETURNS bigint
LANGUAGE sql STABLE
RETURN coalesce((
  SELECT max(returns_transaction.capital(e.date))
  FROM transaction.entries e
  WHERE EXISTS (SELECT FROM transaction.lines l WHERE l.entry = e.id AND l.account LIKE transaction.code('capital') || '%')
), 0);

-- Its guards' WHENs are returns-transaction's rules, shared/models/rules.ts,
-- compiled by its driver, but those it marks sqlOnly and the guards it
-- lists sqlOnly, and the THENs of those from rules their words, its
-- reason and its fix with the values it read; _tests/conformance.test.ts
-- holds them equal.

-- returns:distribution:distribute — the distribution is in the books:
-- one entry, dated the day it was distributed, which posts exactly the
-- lines of its split and no other. The shares the work share buys are
-- credited by writes of their own after it, so none of their lines are
-- in it.
CREATE FUNCTION returns_transaction.posted(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN p.entry IS NULL THEN coalesce(x.distribution::text, 'none') || ' posted no entry. Distribute it again, posting its split.'
    WHEN e.date IS DISTINCT FROM d.distributed
      THEN coalesce(p.entry::text, 'none') || ' is dated ' || coalesce(e.date::text, 'none') || ', not on the day '
        || coalesce(x.distribution::text, 'none') || ' was distributed, ' || coalesce(d.distributed::text, 'none')
        || '. Post it on the day it is distributed.'
    WHEN EXISTS (
      (SELECT l.account, l.side, l.cents FROM returns_transaction.lines(x.distribution) l)
      EXCEPT ALL
      (SELECT t.account, t.side, cella.minor(t.amount) FROM transaction.journal_lines t WHERE t.entry = p.entry)
    ) THEN coalesce(p.entry::text, 'none') || ' does not post the split of ' || coalesce(x.distribution::text, 'none') || '. Post every line of the split.'
    WHEN EXISTS (
      (SELECT t.account, t.side, cella.minor(t.amount) FROM transaction.journal_lines t WHERE t.entry = p.entry)
      EXCEPT ALL
      (SELECT l.account, l.side, l.cents FROM returns_transaction.lines(x.distribution) l)
    ) THEN coalesce(p.entry::text, 'none') || ' posts more than the split of ' || coalesce(x.distribution::text, 'none')
      || '. Post the split''s lines and no other.'
  END
  FROM (SELECT payload ->> 'distribution' AS distribution) x
  LEFT JOIN returns.booked d ON d.id = x.distribution
  LEFT JOIN returns_transaction.distribution p ON p.distribution = x.distribution
  LEFT JOIN transaction.journal_entries e ON e.id = p.entry;
END;

-- returns:distribution:approve — 15 % of the surplus goes to the legal
-- reserve until the reserve reaches the highest amount the capital ever
-- reached (loi n° 78-763 du 19 juillet 1978, art. 33, 1°). The reserve is
-- read from the journal before the distribution is posted, and the
-- capital's highest from every day the journal moved it.
CREATE FUNCTION returns_transaction.reserves(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN returns.share_of(d.id, 'legal') * 100 < cella.minor(d.surplus) * 15
      AND (
        SELECT coalesce(sum(CASE l.side WHEN 'credit' THEN cella.minor(l.amount) ELSE -cella.minor(l.amount) END), 0)
        FROM transaction.journal_lines l
        WHERE l.account = transaction.code('legal-reserve')
      ) < returns_transaction.highest()
      THEN d.id || ' puts less than 15 % in the legal reserve, which is under the highest capital (loi 78-763, art. 33, 1°). Raise the legal share to 15 % of the surplus.'
  END
  FROM (SELECT payload ->> 'distribution' AS distribution) x
  JOIN returns.booked d ON d.id = x.distribution;
END;

INSERT INTO cella.guard (op, fn, owner) VALUES
  ('returns:distribution:distribute', 'returns_transaction.posted(jsonb)', 'returns-transaction'),
  ('returns:distribution:approve', 'returns_transaction.reserves(jsonb)', 'returns-transaction');

GRANT USAGE ON SCHEMA returns_transaction TO cella_app, cella_guards;
GRANT SELECT ON returns_transaction.distribution TO cella_app, cella_guards;
GRANT INSERT ON returns_transaction.distribution TO cella_app;
