-- Money leaves a cash account only through the writes that carry their own
-- power and limit, pay and payroll, whose feat's guards check the entry is
-- exactly that. A post keeps the books and touches no cash account; a
-- correction credits one only to undo what the entry it corrects debited.

-- Both guards here read an entry's lines, several records, so they are
-- SQL's alone, listed sqlOnly by the driver, server/drivers/pg/rules.ts.
-- They judge every line and every cash account, past what any actor
-- reads, so they read the journal's and the chart's guard queries,
-- `transaction.journal_lines` and `account.whole_chart`.

-- transaction:transaction:post — the entry posts to no cash account.
CREATE FUNCTION account_transaction.cashless(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN c.account IS NOT NULL
      THEN x.entry || ' posts to ' || c.account || ', a cash account: money moves through pay or payroll'
  END
  FROM (SELECT payload ->> 'entry' AS entry) x
  LEFT JOIN LATERAL (
    SELECT min(l.account) AS account
    FROM transaction.journal_lines l
    JOIN account.whole_chart a ON a.code = l.account AND a.cash
    WHERE l.entry = x.entry
  ) c ON true;
END;

-- transaction:transaction:adjust — the entry credits no cash account by
-- more than the entry it corrects debited it.
CREATE FUNCTION account_transaction.restores(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN o.account IS NOT NULL
      THEN x.entry || ' credits ' || o.account || ' beyond what ' || coalesce(x.corrects, 'no entry')
        || ' debited it: a correction returns cash, it never pays it out'
  END
  FROM (SELECT payload ->> 'entry' AS entry, payload ->> 'corrects' AS corrects) x
  LEFT JOIN LATERAL (
    SELECT min(c.account) AS account
    FROM (
      SELECT l.account, sum(cella.minor(l.amount)) AS cents
      FROM transaction.journal_lines l
      JOIN account.whole_chart a ON a.code = l.account AND a.cash
      WHERE l.entry = x.entry AND l.side = 'credit'
      GROUP BY l.account
    ) c
    WHERE c.cents > coalesce((
      SELECT sum(cella.minor(k.amount)) FROM transaction.journal_lines k
      WHERE k.entry = x.corrects AND k.account = c.account AND k.side = 'debit'
    ), 0)
  ) o ON true;
END;

INSERT INTO cella.guard (op, fn, owner) VALUES
  ('transaction:transaction:post', 'account_transaction.cashless(jsonb)', 'account-transaction'),
  ('transaction:transaction:adjust', 'account_transaction.restores(jsonb)', 'account-transaction');

-- Each guard reads the accounts of the entry's lines, so each op binds the
-- account too (architecture/grafts.md, "Permission propagation"): each line the
-- payload's `lines` names, the circle of its account read through
-- account's published query, `account.accounts`, never its table, null
-- where the actor reads none, asked record-entry, the power by which the
-- chart reads to whoever keeps the books. A line comes as its JSON text,
-- as circle-person's `bound` lists an element of a list. circle-person's
-- guard judges record-entry over the entry's circle first, then over each
-- line's account's in the payload's order.
CREATE FUNCTION account_transaction.lined(line text) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT a.circle FROM account.accounts a WHERE a.code = (lined.line::jsonb ->> 'account');
END;

SELECT circle_person.register_binding('transaction:transaction:post', 'lines', 'account_transaction.lined(text)', 'record-entry', 'account-transaction');
SELECT circle_person.register_binding('transaction:transaction:adjust', 'lines', 'account_transaction.lined(text)', 'record-entry', 'account-transaction');
