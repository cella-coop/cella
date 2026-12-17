CREATE SCHEMA account_transaction;

-- Every line posts to an account of the chart, and no entry posts into a
-- closed period, whichever write posts it: a transaction's own, or an
-- invoice's through invoice-transaction. It is a line check, registered
-- with the transaction feat, whose own trigger runs it before each line is
-- inserted. It reads the chart, the entry and the month through the
-- feats' published queries, as the line's writer reads them. The month
-- is read FOR SHARE and `account:period:close` updates its period, so a
-- post and a concurrent close are serialised: the close waits for the
-- post, or the post sees the close.
CREATE FUNCTION account_transaction.posts(line transaction.line) RETURNS void LANGUAGE plpgsql AS $$
DECLARE
  day date;
  period text;
  closed date;
BEGIN
  IF NOT EXISTS (SELECT FROM account.accounts a WHERE a.code = line.account) THEN
    RAISE EXCEPTION '% posts to %, which is no account', line.entry, line.account
      USING ERRCODE = 'triggered_action_exception';
  END IF;
  SELECT e.date INTO day FROM transaction.entries e WHERE e.id = line.entry;
  period := to_char(day, 'YYYY-MM');
  SELECT p.closed INTO closed FROM account.months p WHERE p.month = period FOR SHARE;
  IF NOT FOUND THEN
    RAISE EXCEPTION '% is dated %, in no period of the books', line.entry, day
      USING ERRCODE = 'triggered_action_exception';
  END IF;
  IF closed IS NOT NULL THEN
    RAISE EXCEPTION '% is closed: % cannot post into it', period, line.entry
      USING ERRCODE = 'triggered_action_exception';
  END IF;
END
$$;

SELECT transaction.register_line_check('account_transaction.posts(transaction.line)', 'account-transaction');

-- The trial balance: each account's debits and credits from the journal,
-- in cents; `balance` is signed, debit positive. It reads the chart and
-- the journal through their published queries.
CREATE VIEW account_transaction.balance AS
SELECT a.code, a.label, a.kind,
       coalesce(sum(cella.minor(l.amount)) FILTER (WHERE l.side = 'debit'), 0) AS debit,
       coalesce(sum(cella.minor(l.amount)) FILTER (WHERE l.side = 'credit'), 0) AS credit,
       coalesce(sum(CASE l.side WHEN 'debit' THEN cella.minor(l.amount) ELSE -cella.minor(l.amount) END), 0) AS balance
FROM account.accounts a
LEFT JOIN transaction.lines l ON l.account = a.code
GROUP BY a.code, a.label, a.kind;

GRANT USAGE ON SCHEMA account_transaction TO cella_app, cella_guards;
GRANT SELECT ON account_transaction.balance TO cella_app, cella_guards;
