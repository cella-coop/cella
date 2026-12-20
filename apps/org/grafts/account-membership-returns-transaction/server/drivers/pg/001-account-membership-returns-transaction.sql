CREATE SCHEMA account_membership_returns_transaction;

-- What each associate's part of a year's work share employed in shares of
-- the capital, by the write that credits it after the distribution: the
-- shares, their value, the capital account they credit, the day they are
-- blocked until (Code du travail, art. L3324-10) and the entry that
-- posted them. One per associate and distribution.
CREATE TABLE account_membership_returns_transaction.credit (
  circle text NOT NULL DEFAULT circle.assembly() REFERENCES circle.circle,
  distribution text NOT NULL,
  member text NOT NULL,
  account text NOT NULL,
  shares integer NOT NULL CHECK (shares > 0),
  currency char(3) NOT NULL DEFAULT cella.base() CHECK (currency ~ '^[A-Z]{3}$'),
  amount cella.amount NOT NULL,
  until date NOT NULL,
  entry text NOT NULL,
  PRIMARY KEY (distribution, member)
);
COMMENT ON TABLE account_membership_returns_transaction.credit IS 'record: a capital line, an associate''s part of a year''s work share employed in shares';

-- The associates whose part of a distributed split buys shares and who
-- are not credited yet, in the order of their capital accounts: whom the
-- writes that follow the distribution credit. It runs as its owner, since
-- whoever approved the split may read no colleague's part, and says no
-- more than who, and that only to whoever reads the distribution in its
-- circle and to a write.
CREATE FUNCTION account_membership_returns_transaction.employable(ref text)
RETURNS TABLE (member text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, pg_temp
BEGIN ATOMIC
  SELECT p.worker
  FROM account_membership_returns.split p
  JOIN returns.booked d ON d.id = p.distribution AND d.distributed IS NOT NULL
  WHERE p.distribution = ref AND p.shares > 0
    AND ((SELECT circle.whole()) OR d.circle = ANY ((SELECT circle.reads('{returns}'))::text[]))
    AND NOT EXISTS (SELECT FROM account_membership_returns_transaction.credit c WHERE c.distribution = ref AND c.member = p.worker)
  ORDER BY (SELECT min(a.code) FROM account.accounts a WHERE a.holder = p.worker AND a.parent = account.code('paid-capital') AND NOT a.frozen), p.worker;
END;

REVOKE EXECUTE ON FUNCTION account_membership_returns_transaction.employable(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION account_membership_returns_transaction.employable(text) TO cella_app;
COMMENT ON FUNCTION account_membership_returns_transaction.employable(text) IS 'audience: shared by ref: who a distributed split credits, for whoever reads the distribution';

-- Its WHENs are account-membership-returns-transaction's rules,
-- shared/models/rules.ts, compiled by its driver, but those it marks
-- sqlOnly; _tests/conformance.test.ts holds them equal, and each THEN
-- its rule's words.

-- returns:part:employ — the member's part of the distribution buys
-- shares, as account_membership_returns.split gives on the verdict date;
-- this write made their one credit, of exactly those shares at that value,
-- blocked until the day the law sets, on a capital account under 1013
-- they hold, not frozen; and its entry posts exactly 424 (the work share
-- owed) debited and that account credited by it, and no other line, so
-- it touches no cash account. What the member holds is the membership
-- feat's, which keeps no history of it, so that the shares were added to
-- it is not checked here.
CREATE FUNCTION account_membership_returns_transaction.employs(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN s.worker IS NULL
      THEN 'the member''s part of ' || coalesce(x.distribution::text, 'none') || ' buys no shares. Employ a part that buys shares.'
    WHEN c.member IS NULL OR c.entry IS DISTINCT FROM x.entry
      THEN 'this write credited the member no shares of ' || coalesce(x.distribution::text, 'none') || '. Credit the shares in the write that employs the part.'
    WHEN c.shares IS DISTINCT FROM s.shares OR cella.minor(c.amount)::numeric IS DISTINCT FROM s.capital::numeric OR c.until IS DISTINCT FROM s.until
      THEN 'the credit of ' || coalesce(x.distribution::text, 'none') || ' is not the shares its terms give, at their value, blocked until the day the law sets. Credit what the split gives.'
    WHEN a.code IS NULL OR a.holder IS DISTINCT FROM x.member OR a.parent IS DISTINCT FROM account.code('paid-capital') OR a.frozen IS DISTINCT FROM FALSE
      THEN coalesce(c.account::text, 'none') || ' is no open capital account of the member''s. Credit their capital account under the members'' paid capital, not frozen.'
    WHEN EXISTS (
      (SELECT transaction.code('work-share') AS account, 'debit'::text AS side, cella.minor(c.amount) AS cents
       UNION ALL SELECT c.account, 'credit', cella.minor(c.amount))
      EXCEPT ALL
      (SELECT l.account, l.side::text, cella.minor(l.amount) FROM transaction.lines l WHERE l.entry = x.entry)
    ) OR EXISTS (
      (SELECT l.account, l.side::text, cella.minor(l.amount) FROM transaction.lines l WHERE l.entry = x.entry)
      EXCEPT ALL
      (SELECT transaction.code('work-share'), 'debit'::text, cella.minor(c.amount)
       UNION ALL SELECT c.account, 'credit', cella.minor(c.amount))
    ) THEN coalesce(x.entry::text, 'none') || ' does not post exactly the shares the member''s part buys. Post ' || coalesce(transaction.code('work-share')::text, 'none') || ', the work share owed, debited and their capital account credited, and no other line.'
  END
  FROM (SELECT payload ->> 'distribution' AS distribution, payload ->> 'member' AS member, payload ->> 'entry' AS entry) x
  LEFT JOIN account_membership_returns.split s ON s.distribution = x.distribution AND s.worker = x.member AND s.shares > 0
  LEFT JOIN account_membership_returns_transaction.credit c ON c.distribution = x.distribution AND c.member = x.member
  LEFT JOIN account.accounts a ON a.code = c.account;
END;

INSERT INTO cella.guard (op, fn, owner) VALUES
  ('returns:part:employ', 'account_membership_returns_transaction.employs(jsonb)', 'account-membership-returns-transaction');

GRANT USAGE ON SCHEMA account_membership_returns_transaction TO cella_app, cella_guards;
GRANT SELECT ON account_membership_returns_transaction.credit TO cella_app, cella_guards;
GRANT INSERT ON account_membership_returns_transaction.credit TO cella_app;
