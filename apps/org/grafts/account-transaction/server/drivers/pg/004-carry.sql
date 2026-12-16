-- Its WHENs are account-transaction's rules, shared/models/rules.ts,
-- compiled by its driver, but those it marks sqlOnly;
-- _tests/conformance.test.ts holds them equal.

-- account-transaction:entry:carry — an entry carried over from the books
-- of the coop's last tool, such as the à-nouveaux entry of its opening
-- balances: the entry the payload names, on its date and with its lines,
-- and each account it opened, as the payload names them, in the chart and
-- of the kind its code's class makes it. Unlike a post it may touch a
-- cash account, since it records money that moved before cella, not money
-- moving now; so it needs a power of its own, `carry-books`, which no
-- mandate that keeps the books grants by itself. The journal's triggers
-- still refuse an entry that does not balance or falls in no open period.
-- It judges the entry and the chart past what any actor reads, through
-- the journal's and the chart's guard queries.
CREATE FUNCTION account_transaction.carries(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN e.id IS NULL THEN 'no entry ' || coalesce(x.entry, 'is named')
    WHEN e.date IS DISTINCT FROM x.date THEN e.id || ' is not the entry the write carried over'
    WHEN (SELECT count(*) FROM transaction.journal_lines l WHERE l.entry = e.id) IS DISTINCT FROM jsonb_array_length(coalesce(payload -> 'lines', '[]'::jsonb))::bigint
      OR (SELECT sum(cella.minor(l.amount)) FROM transaction.journal_lines l WHERE l.entry = e.id AND l.side = 'debit')
         IS DISTINCT FROM (SELECT sum((p ->> 'cents')::bigint) FROM jsonb_array_elements(payload -> 'lines') p WHERE p ->> 'side' = 'debit')
      THEN e.id || ' is not the entry the write carried over'
    WHEN u.unopened IS NOT NULL THEN u.unopened
  END
  FROM (SELECT payload ->> 'entry' AS entry, (payload ->> 'date')::date AS date) x
  LEFT JOIN transaction.journal_entries e ON e.id = x.entry
  LEFT JOIN LATERAL (
    SELECT string_agg(o.code || ' was not opened as the write names', '; ' ORDER BY o.code) AS unopened
    FROM jsonb_array_elements_text(coalesce(payload -> 'opened', '[]'::jsonb)) AS o(code)
    LEFT JOIN account.whole_chart a ON a.code = o.code
    WHERE a.code IS NULL OR a.kind IS DISTINCT FROM account.kind_of(o.code)
  ) u ON true;
END;

INSERT INTO cella.guard (op, fn, owner) VALUES
  ('account-transaction:entry:carry', 'account_transaction.carries(jsonb)', 'account-transaction');

INSERT INTO cella.power (op, power, amount, owner) VALUES
  ('account-transaction:entry:carry', 'carry-books', NULL, 'account-transaction');
