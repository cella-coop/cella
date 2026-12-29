-- Its WHENs are account-transaction's rules, shared/models/rules.ts,
-- compiled by its driver, but those it marks sqlOnly;
-- _tests/conformance.test.ts holds them equal, and each THEN its
-- rule's words.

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
    WHEN e.id IS NULL THEN 'no entry ' || coalesce(x.entry::text, 'none') || '. Record the entry the write carries over.'
    WHEN e.date IS DISTINCT FROM x.date
      THEN coalesce(e.id::text, 'none') || ' is dated ' || coalesce(e.date::text, 'none') || ', not ' || coalesce(x.date::text, 'none') || ' as the write carried it over. Carry the entry over on the date its books give.'
    WHEN (SELECT count(*) FROM transaction.journal_lines l WHERE l.entry = e.id) IS DISTINCT FROM jsonb_array_length(coalesce(payload -> 'lines', '[]'::jsonb))::bigint
      OR (SELECT sum(cella.minor(l.amount)) FROM transaction.journal_lines l WHERE l.entry = e.id AND l.side = 'debit')
         IS DISTINCT FROM (SELECT sum((p ->> 'cents')::bigint) FROM jsonb_array_elements(payload -> 'lines') p WHERE p ->> 'side' = 'debit')
      THEN coalesce(e.id::text, 'none') || ' is not the entry the write carried over, with its lines. Carry the entry over with the lines its books give.'
    WHEN u.unopened IS NOT NULL
      THEN 'an account was not opened as the write names: ' || coalesce(u.unopened::text, 'none') || '. Open each account the entry names of its class''s kind.'
  END
  FROM (SELECT payload ->> 'entry' AS entry, (payload ->> 'date')::date AS date) x
  LEFT JOIN transaction.journal_entries e ON e.id = x.entry
  LEFT JOIN LATERAL (
    SELECT string_agg(o.code, ', ' ORDER BY o.code) AS unopened
    FROM jsonb_array_elements_text(coalesce(payload -> 'opened', '[]'::jsonb)) AS o(code)
    LEFT JOIN account.whole_chart a ON a.code = o.code
    WHERE a.code IS NULL OR a.kind IS DISTINCT FROM account.kind_of(o.code)
  ) u ON true;
END;

INSERT INTO cella.guard (op, fn, owner) VALUES
  ('account-transaction:entry:carry', 'account_transaction.carries(jsonb)', 'account-transaction');

INSERT INTO cella.power (op, power, amount, owner) VALUES
  ('account-transaction:entry:carry', 'carry-books', NULL, 'account-transaction');

-- A carry binds each account it opens too, so it needs carry-books, the
-- power the chart reads by, over each account's circle as well: its
-- owning circle, read through account's published query,
-- `account.accounts`, by each code the payload's `opened` lists, null
-- where there is none. circle-person's guard judges the entry's circle
-- first, then each account's in the list's order; a carry opening none
-- binds none.
CREATE FUNCTION account_transaction.bound(code text) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT a.circle FROM account.accounts a WHERE a.code = bound.code;
END;

SELECT circle_person.register_binding('account-transaction:entry:carry', 'opened', 'account_transaction.bound(text)', 'carry-books', 'account-transaction');

-- Its record's own feat is an end too (architecture/grafts.md, "Permission
-- propagation"): the entry's circle, read from the transaction by the id the payload's `entry`
-- names through transaction's published query, `transaction.entries`, never its table, null
-- where there is none, so circle-person's guard judges carry-books over the
-- circle the transaction is in, and not only over the one the payload names.
CREATE FUNCTION account_transaction.owning(id text) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT r.circle FROM transaction.entries r WHERE r.id = owning.id;
END;

SELECT circle_person.register_binding('account-transaction:entry:carry', 'entry', 'account_transaction.owning(text)', 'carry-books', 'account-transaction');
