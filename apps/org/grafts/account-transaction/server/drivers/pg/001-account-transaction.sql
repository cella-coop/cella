CREATE SCHEMA account_transaction;

-- Every line posts to an account of the chart, and no entry posts into a
-- closed period, whichever write posts it: a transaction's own, or an
-- invoice's through invoice-transaction. The first is a line check, the
-- second an entry check, each registered with the transaction feat, whose
-- own triggers run them before each line and each entry is inserted.
-- Each reads the chart and the months through the account feat's
-- published queries, as the writer reads them; the period is judged by
-- the entry's own date, never read back from the journal, so a dry run,
-- which reads as its reader, judges an entry its reader may not read as
-- its signed write would. The month is read FOR SHARE and
-- `account:period:close` updates its period, so a post and a concurrent
-- close are serialised: the close waits for the post, or the post sees
-- the close.
CREATE FUNCTION account_transaction.posts(line transaction.line) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF NOT EXISTS (SELECT FROM account.accounts a WHERE a.code = line.account) THEN
    RAISE EXCEPTION '% posts to %, which is no account', line.entry, line.account
      USING ERRCODE = 'triggered_action_exception';
  END IF;
END
$$;

CREATE FUNCTION account_transaction.dated(entry transaction.entry) RETURNS void LANGUAGE plpgsql AS $$
DECLARE
  period text := to_char(entry.date, 'YYYY-MM');
  closed date;
BEGIN
  SELECT p.closed INTO closed FROM account.months p WHERE p.month = period FOR SHARE;
  IF NOT FOUND THEN
    RAISE EXCEPTION '% is dated %, in no period of the books', entry.id, entry.date
      USING ERRCODE = 'triggered_action_exception';
  END IF;
  IF closed IS NOT NULL THEN
    RAISE EXCEPTION '% is closed: % cannot post into it', period, entry.id
      USING ERRCODE = 'triggered_action_exception';
  END IF;
END
$$;

SELECT transaction.register_line_check('account_transaction.posts(transaction.line)', 'account-transaction');
SELECT transaction.register_entry_check('account_transaction.dated(transaction.entry)', 'account-transaction');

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
