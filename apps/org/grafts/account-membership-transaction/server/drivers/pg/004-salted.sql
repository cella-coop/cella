-- The amount of a payment in and of a draw is personal data of its member,
-- of class `books`: the write's payload commits to it, and the vault keeps
-- it, so the log's digest confirms no guess at a colleague's capital; the
-- journal shows it as the books do, on lines that name the member, which
-- the payload commits to as well (the transaction feat's `logged`). Once a
-- former member's clock runs out the sweep redacts it to NULL, so the
-- amounts are nullable. A repayment's amount is logged as given: it falls
-- due after its member left, perhaps after their erasure, which refuses
-- any later value of their class.
ALTER TABLE account_membership_transaction.paid ALTER COLUMN amount DROP NOT NULL;
ALTER TABLE account_membership_transaction.draw ALTER COLUMN amount DROP NOT NULL;

INSERT INTO cella.personal (schema, tab, col, class, subject, owner) VALUES
  ('account_membership_transaction', 'paid', 'amount', 'books', 'member', 'account-membership-transaction'),
  ('account_membership_transaction', 'draw', 'amount', 'books', 'member', 'account-membership-transaction');

-- account:account:draw — as before, the amount read from the draw its
-- write recorded, since the payload commits to it.
CREATE OR REPLACE FUNCTION account_membership_transaction.draws(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN x.member IS DISTINCT FROM cella.actor()
      THEN 'a member draws only on their own account. Sign in as the member who draws.'
    WHEN m.status IS DISTINCT FROM 'active'
      THEN 'the member is ' || coalesce(m.status::text, 'none') || ', and only an active member draws. Draw as an active member.'
    WHEN w.account IS NULL THEN 'the member holds no capital account. Subscribe their shares first.'
    WHEN w.frozen = TRUE
      THEN 'the member''s capital account ' || coalesce(w.account::text, 'none') || ' is frozen. Draw nothing until it is repaid.'
    WHEN d.amount IS NULL
      THEN coalesce(x.entry::text, 'none') || ' records no draw of the member''s. Record the draw with its entry.'
    WHEN w.allowance IS NULL OR w.drawn > w.allowance
      THEN 'a draw of ' || coalesce(d.amount::text, 'none') || ' cents brings what the member drew to ' || coalesce(w.drawn::text, 'none') || ' cents, past their draw limit of ' || coalesce(w.allowance::text, 'none') || ' cents. Draw no more than is left of it.'
    WHEN (
      SELECT count(*) FILTER (WHERE NOT ((l.account = transaction.code('member-current') AND l.side = 'debit') OR (l.account = transaction.code('bank') AND l.side = 'credit'))) <> 0
        OR count(*) <> 2 OR count(DISTINCT l.account) <> 2 OR bool_or(cella.minor(l.amount) <> d.amount)
      FROM transaction.lines l WHERE l.entry = x.entry
    ) THEN coalesce(x.entry::text, 'none') || ' is not a draw of ' || coalesce(d.amount::text, 'none') || ' cents: ' || coalesce(transaction.code('member-current')::text, 'none') || ' debited and ' || coalesce(transaction.code('bank')::text, 'none') || ' credited by it, nothing else. Post the draw alone.'
  END
  FROM (SELECT payload ->> 'member' AS member, payload ->> 'entry' AS entry) x
  LEFT JOIN membership.roster m ON m.address = x.member
  LEFT JOIN account_membership_transaction.drawn w ON w.member = x.member
  LEFT JOIN (SELECT d.entry, d.member, cella.minor(d.amount) AS amount FROM account_membership_transaction.draw d) d
    ON d.entry = x.entry AND d.member = x.member;
END;

-- account:capital:pay — as before, the amount read from the payment in its
-- write recorded, since the payload commits to it.
CREATE OR REPLACE FUNCTION account_membership_transaction.pays(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN c.member IS NULL
      THEN 'the member has no subscription to pay. Pay in on a member''s subscription.'
    WHEN d.amount IS NULL
      THEN coalesce(x.entry::text, 'none') || ' records no payment from the bank on the member''s subscription. Record the payment with its entry.'
    WHEN c.unpaid < 0
      THEN 'a payment of ' || coalesce(d.amount::text, 'none') || ' cents exceeds what the member owes on their subscription, ' || coalesce((c.unpaid + d.amount)::text, 'none') || ' cents. Pay in no more than they owe.'
    WHEN EXISTS (
      (SELECT p.account, p.side, p.cents FROM account_membership_transaction.paying(c.account, d.amount) p)
      EXCEPT ALL
      (SELECT l.account, l.side, cella.minor(l.amount) FROM transaction.lines l WHERE l.entry = x.entry)
    ) OR EXISTS (
      (SELECT l.account, l.side, cella.minor(l.amount) FROM transaction.lines l WHERE l.entry = x.entry)
      EXCEPT ALL
      (SELECT p.account, p.side, p.cents FROM account_membership_transaction.paying(c.account, d.amount) p)
    ) THEN coalesce(x.entry::text, 'none') || ' is not a payment of ' || coalesce(d.amount::text, 'none') || ' cents on the member''s subscription: ' || coalesce(transaction.code('bank')::text, 'none') || ' debited and ' || coalesce(transaction.code('capital-called')::text, 'none') || ' credited, ' || coalesce(transaction.code('capital-unpaid')::text, 'none') || ' debited and ' || coalesce(c.account::text, 'none') || ' credited, nothing else. Post the payment alone.'
  END
  FROM (SELECT payload ->> 'member' AS member, payload ->> 'entry' AS entry) x
  LEFT JOIN account_membership_transaction.called c ON c.member = x.member
  LEFT JOIN (SELECT d.entry, d.member, cella.minor(d.amount) AS amount FROM account_membership_transaction.paid d WHERE d.via = 'bank') d
    ON d.entry = x.entry AND d.member = x.member;
END;

-- What an exit cancelled of a subscription is what its member had not
-- paid, so personal data of theirs, of class `books`, as their payments
-- are: the withdrawal's payload commits to it, and the vault keeps it.
INSERT INTO cella.personal (schema, tab, col, class, subject, owner) VALUES
  ('account_membership_transaction', 'subscription', 'cancelled', 'books', 'member', 'account-membership-transaction');
