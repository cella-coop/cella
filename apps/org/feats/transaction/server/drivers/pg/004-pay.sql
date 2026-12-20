-- Paying a supplier needs pay-supplier, within the mandate's limit for the
-- amount paid, which the payload names.
INSERT INTO cella.power (op, power, amount, owner) VALUES
  ('transaction:transaction:pay', 'pay-supplier', 'amount', 'transaction');

-- A payment is an entry of the coop's books, the root's: it names no
-- circle, its row the assembly's.
SELECT circle.register_rootward('transaction:transaction:pay', 'transaction');

-- Each WHEN of transaction.pays is transaction's rules,
-- shared/models/rules.ts, compiled by its driver, but the one it
-- marks sqlOnly, and each THEN its words, its reason and its fix with
-- the values it read; _tests/conformance.test.ts holds them equal.

-- transaction:transaction:pay — the entry is exactly a payment: the
-- supplier role debited and the bank credited, by the amount the
-- payload names, so the limit caps what left the bank.
CREATE FUNCTION transaction.pays(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN e.id IS NULL THEN 'no entry ' || coalesce(p.entry::text, 'none') || '. Name the entry the write posted.'
    WHEN p.amount IS NULL THEN coalesce(e.id::text, 'none') || ' names no amount. Name the amount paid.'
    WHEN (
      SELECT count(*) FILTER (WHERE NOT (
        (l.account = transaction.code('supplier') AND l.side = 'debit') OR (l.account = transaction.code('bank') AND l.side = 'credit')
      )) <> 0
        OR count(*) <> 2
        OR count(DISTINCT l.account) <> 2
        OR bool_or(cella.minor(l.amount) <> p.amount)
      FROM transaction.line l WHERE l.entry = e.id
    ) THEN coalesce(e.id::text, 'none') || ' is not a payment of ' || coalesce(p.amount::text, 'none') || ' cents. Debit '
      || coalesce(transaction.code('supplier')::text, 'none') || ' and credit ' || coalesce(transaction.code('bank')::text, 'none') || ' by it, nothing else.'
  END
  FROM (SELECT payload ->> 'entry' AS entry, (payload ->> 'amount')::bigint AS amount) p
  LEFT JOIN transaction.entry e ON e.id = p.entry;
END;

INSERT INTO cella.guard (op, fn, owner) VALUES ('transaction:transaction:pay', 'transaction.pays(jsonb)', 'transaction');
