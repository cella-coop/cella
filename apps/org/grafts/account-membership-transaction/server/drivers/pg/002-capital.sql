-- Capital paid in and paid out, on the PCG's accounts (Règlement ANC n°
-- 2014-03, class 1 and 456, as the PCG's account list gives them; the
-- regulation's text is not verified on Légifrance, which refuses the box).
-- A SCOP's capital is variable and called whole when it is subscribed, so
-- a subscription is capital subscribed and called but not paid: 4562
-- (Apporteurs, capital appelé non versé) debited and 1012 (Capital
-- souscrit, appelé, non versé) credited. Each payment is money received,
-- 4562 credited, and moves what it pays from 1012 to the associate's own
-- account under 1013 (Capital souscrit, appelé, versé). An associate who
-- leaves has their paid-up capital moved to 4567 (Associés, capital à
-- rembourser), what they had not paid cancelled, and the repayments the
-- statutes set drawn up; each repayment pays 4567 from the bank.

-- What a subscription cost, the shares at the share's value on the day,
-- in the currency of the capital terms governing it, and what of it the
-- exit cancelled, unpaid.
ALTER TABLE account_membership_transaction.subscription
  ADD COLUMN currency char(3) NOT NULL DEFAULT cella.base() CHECK (currency ~ '^[A-Z]{3}$'),
  ADD COLUMN amount cella.amount,
  ADD COLUMN cancelled cella.amount;

-- What an associate paid in on their subscription, the entry that posted
-- it and how: from the bank, or withheld from their pay.
CREATE TABLE account_membership_transaction.paid (
  circle text NOT NULL DEFAULT circle.assembly() REFERENCES circle.circle,
  entry text NOT NULL,
  member text NOT NULL,
  currency char(3) NOT NULL DEFAULT cella.base() CHECK (currency ~ '^[A-Z]{3}$'),
  amount cella.amount NOT NULL,
  via text NOT NULL CHECK (via IN ('bank', 'pay')),
  PRIMARY KEY (entry, member)
);
COMMENT ON TABLE account_membership_transaction.paid IS 'record: a capital line, what a member paid in';

CREATE INDEX ON account_membership_transaction.paid (member);

-- Records a payment in its entry posted: this graft's published write of
-- `paid`, by which a graft above records one in the write that posts it,
-- as an instalment withheld from a member's pay, and never inserts the
-- row itself; in `currency`, the coop's base where it names none.
CREATE FUNCTION account_membership_transaction.pay_in(entry text, member text, amount cella.amount, via text, currency text) RETURNS void
LANGUAGE sql
BEGIN ATOMIC
  INSERT INTO account_membership_transaction.paid (entry, member, currency, amount, via)
  VALUES (pay_in.entry, pay_in.member, coalesce(pay_in.currency, cella.base()), pay_in.amount, pay_in.via);
END;

-- Each subscription: what it cost, what is paid, what the exit cancelled
-- and what is left to pay.
CREATE VIEW account_membership_transaction.called AS
SELECT s.member, s.account, s.shares, cella.minor(s.amount) AS amount,
       coalesce(p.paid, 0) AS paid, coalesce(cella.minor(s.cancelled), 0) AS cancelled,
       cella.minor(s.amount) - coalesce(p.paid, 0) - coalesce(cella.minor(s.cancelled), 0) AS unpaid
FROM account_membership_transaction.subscription s
LEFT JOIN (
  SELECT d.member, sum(cella.minor(d.amount))::bigint AS paid FROM account_membership_transaction.paid d GROUP BY d.member
) p ON p.member = s.member
WHERE s.amount IS NOT NULL;

-- The lines a payment in posts: the money received against 4562, and
-- what it pays moved from 1012 to the associate's capital account.
CREATE FUNCTION account_membership_transaction.paying(capital text, paid bigint)
RETURNS TABLE (account text, side text, cents bigint)
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT x.code, x.side, paying.paid
  FROM (VALUES (transaction.code('bank'), 'debit', 1), (transaction.code('capital-called'), 'credit', 2), (transaction.code('capital-unpaid'), 'debit', 3), (paying.capital, 'credit', 4)) x (code, side, n)
  ORDER BY x.n;
END;

-- Each guard's WHENs are account-membership-transaction's rules,
-- shared/models/rules.ts, compiled by its driver, but those it marks
-- sqlOnly; _tests/conformance.test.ts holds them equal, and each THEN
-- its rule's words.

-- account:capital:pay — an associate pays in on their subscription from
-- the bank, never more than they owe, and the entry is exactly that.
CREATE FUNCTION account_membership_transaction.pays(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN c.member IS NULL THEN 'the member has no subscription to pay'
    WHEN c.unpaid < 0
      THEN 'a payment of ' || x.amount || ' cents exceeds what the member owes on their subscription, '
        || (c.unpaid + x.amount) || ' cents'
    WHEN NOT EXISTS (
      SELECT FROM account_membership_transaction.paid d
      WHERE d.entry = x.entry AND d.member = x.member AND d.via = 'bank' AND cella.minor(d.amount) = x.amount
    ) OR EXISTS (
      (SELECT p.account, p.side, p.cents FROM account_membership_transaction.paying(c.account, x.amount) p)
      EXCEPT ALL
      (SELECT l.account, l.side, cella.minor(l.amount) FROM transaction.lines l WHERE l.entry = x.entry)
    ) OR EXISTS (
      (SELECT l.account, l.side, cella.minor(l.amount) FROM transaction.lines l WHERE l.entry = x.entry)
      EXCEPT ALL
      (SELECT p.account, p.side, p.cents FROM account_membership_transaction.paying(c.account, x.amount) p)
    ) THEN coalesce(x.entry, 'the entry') || ' is not a payment of ' || x.amount || ' cents on the member''s subscription: '
      || transaction.code('bank') || ' debited and ' || transaction.code('capital-called') || ' credited, ' || transaction.code('capital-unpaid') || ' debited and ' || c.account || ' credited, nothing else'
  END
  FROM (SELECT payload ->> 'member' AS member, (payload ->> 'amount')::bigint AS amount, payload ->> 'entry' AS entry) x
  LEFT JOIN account_membership_transaction.called c ON c.member = x.member;
END;

-- What a departed associate is repaid of their capital: each repayment
-- by its number, the day it falls due, its amount, and the entry and day
-- that paid it. A repayment paid never changes.
CREATE TABLE account_membership_transaction.repayment (
  circle text NOT NULL DEFAULT circle.assembly() REFERENCES circle.circle,
  member text NOT NULL,
  n integer NOT NULL CHECK (n > 0),
  due date NOT NULL,
  currency char(3) NOT NULL DEFAULT cella.base() CHECK (currency ~ '^[A-Z]{3}$'),
  amount cella.amount NOT NULL,
  entry text,
  paid date,
  PRIMARY KEY (member, n),
  CHECK ((entry IS NULL) = (paid IS NULL))
);
COMMENT ON TABLE account_membership_transaction.repayment IS 'record: a capital line, what a departed associate is repaid of their capital';

CREATE FUNCTION account_membership_transaction.stays_repaid() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.paid IS NOT NULL THEN
    RAISE EXCEPTION 'the member''s repayment % was paid on %', OLD.n, OLD.paid
      USING ERRCODE = 'triggered_action_exception';
  END IF;
  RETURN coalesce(NEW, OLD);
END
$$;

CREATE TRIGGER stays_repaid BEFORE UPDATE OR DELETE ON account_membership_transaction.repayment
  FOR EACH ROW EXECUTE FUNCTION account_membership_transaction.stays_repaid();

-- account:capital:repay — a departed associate's repayment, paid by this
-- write once it has fallen due and after every one before it, and the
-- entry is exactly it: 4567 debited and the bank, 512, credited.
CREATE FUNCTION account_membership_transaction.repays(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN r.member IS NULL
      THEN 'the member has no repayment ' || coalesce(x.n::text, 'none') || '. Name a repayment drawn up for a departed member.'
    WHEN r.entry IS DISTINCT FROM x.entry
      THEN 'the member''s repayment ' || coalesce(x.n::text, 'none') || ' was paid on ' || coalesce(r.paid::text, 'none') || ' by ' || coalesce(r.entry::text, 'none') || '. Pay a repayment not yet paid.'
    WHEN r.due > cella.verdict_date()
      THEN 'the member''s repayment ' || coalesce(x.n::text, 'none') || ' falls due on ' || coalesce(r.due::text, 'none') || '. Pay it from the day it falls due.'
    WHEN EXISTS (SELECT FROM account_membership_transaction.repayment e WHERE e.member = x.member AND e.n < x.n AND e.paid IS NULL)
      THEN 'the member''s repayment ' || coalesce(f.first::text, 'none') || ' comes first. Pay the member''s repayments in their turn.'
    WHEN (
      SELECT count(*) FILTER (WHERE NOT ((l.account = transaction.code('capital-repayable') AND l.side = 'debit') OR (l.account = transaction.code('bank') AND l.side = 'credit'))) <> 0
        OR count(*) <> 2 OR count(DISTINCT l.account) <> 2 OR bool_or(cella.minor(l.amount) <> cella.minor(r.amount))
      FROM transaction.lines l WHERE l.entry = x.entry
    ) THEN coalesce(x.entry::text, 'none') || ' is not the member''s repayment ' || coalesce(x.n::text, 'none') || ' of ' || coalesce(cella.minor(r.amount)::text, 'none') || ' cents: ' || coalesce(transaction.code('capital-repayable')::text, 'none') || ' debited and ' || coalesce(transaction.code('bank')::text, 'none') || ' credited by it, nothing else. Post the repayment alone.'
  END
  FROM (SELECT payload ->> 'member' AS member, (payload ->> 'n')::integer AS n, payload ->> 'entry' AS entry) x
  LEFT JOIN account_membership_transaction.repayment r ON r.member = x.member AND r.n = x.n
  CROSS JOIN LATERAL (
    SELECT min(e.n) AS first FROM account_membership_transaction.repayment e WHERE e.member = x.member AND e.paid IS NULL
  ) f;
END;

-- What each departed associate is owed: their repayments, paid and due.
CREATE VIEW account_membership_transaction.owed AS
SELECT r.member, count(*)::integer AS repayments,
       sum(cella.minor(r.amount))::bigint AS amount,
       coalesce(sum(cella.minor(r.amount)) FILTER (WHERE r.paid IS NOT NULL), 0)::bigint AS repaid,
       coalesce(sum(cella.minor(r.amount)) FILTER (WHERE r.paid IS NULL), 0)::bigint AS left,
       min(r.due) FILTER (WHERE r.paid IS NULL) AS next
FROM account_membership_transaction.repayment r
GROUP BY r.member;

INSERT INTO cella.guard (op, fn, owner) VALUES
  ('account:capital:pay', 'account_membership_transaction.pays(jsonb)', 'account-membership-transaction'),
  ('account:capital:repay', 'account_membership_transaction.repays(jsonb)', 'account-membership-transaction');

-- pays and repays read the entry their write posted, so each op binds the
-- transaction too (architecture/grafts.md, "Permission propagation"): the entry
-- the payload's `entry` names, its circle read through transaction's
-- published query, `transaction.entries`, never its table, null where
-- there is none, asked record-entry, the power transaction names over its
-- entries. circle-person's guard judges record-receipt or repay-capital
-- over the record's circle first, then record-entry over the entry's.
CREATE FUNCTION account_membership_transaction.bound(entry text) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT e.circle FROM transaction.entries e WHERE e.id = bound.entry;
END;

SELECT circle_person.register_binding('account:capital:pay', 'entry', 'account_membership_transaction.bound(text)', 'record-entry', 'account-membership-transaction');
SELECT circle_person.register_binding('account:capital:repay', 'entry', 'account_membership_transaction.bound(text)', 'record-entry', 'account-membership-transaction');

GRANT SELECT ON account_membership_transaction.paid, account_membership_transaction.called,
  account_membership_transaction.repayment, account_membership_transaction.owed TO cella_app, cella_guards;
GRANT INSERT ON account_membership_transaction.paid, account_membership_transaction.repayment TO cella_app;
GRANT UPDATE (cancelled) ON account_membership_transaction.subscription TO cella_app;
GRANT UPDATE (entry, paid) ON account_membership_transaction.repayment TO cella_app;

-- account:capital:subscribe — a member admitted subscribes their shares,
-- by the write that follows their admission: they are active and hold
-- shares `account.subscribe_flaw` finds sound on the verdict date, at
-- least the minimum of the terms governing it, which value a share, its
-- month open; this write made their one subscription, of exactly their
-- shares at that value, on a capital account under 1013 they hold; and the
-- entry is exactly it, 4562 debited and 1012 credited. Its reasons name
-- no person: a subscription refused at a close is forgone, its reason in
-- the log.
CREATE FUNCTION account_membership_transaction.subscribes(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN m.address IS NULL THEN 'the subscriber is no member. Admit them first.'
    WHEN m.status <> 'active'
      THEN 'the subscriber is ' || coalesce(m.status::text, 'none') || ', and only a member admitted subscribes. Subscribe as the write that follows an admission.'
    WHEN m.shares = 0
      THEN 'the subscriber holds no shares to subscribe. Admit them with their shares.'
    WHEN account.subscribe_flaw(m.shares, cella.verdict_date()) IS NOT NULL
      THEN 'the shares are not sound on the terms of the day: ' || coalesce((account.subscribe_flaw(m.shares, cella.verdict_date()))::text, 'none') || '. Subscribe at least the minimum, its month open.'
    WHEN s.member IS NULL OR s.entry IS DISTINCT FROM x.entry OR s.account IS DISTINCT FROM x.account
      THEN coalesce(x.entry::text, 'none') || ' is not the member''s subscription. Make their one subscription by this write.'
    WHEN s.shares <> m.shares OR cella.minor(s.amount) IS DISTINCT FROM m.shares * cella.minor(t.share)
      THEN 'the subscription is not the member''s ' || coalesce(m.shares::text, 'none') || ' shares at ' || coalesce(cella.minor(t.share)::text, 'none') || ' cents each. Subscribe exactly their shares at the value of the day.'
    WHEN NOT EXISTS (SELECT FROM account.accounts a WHERE a.code = s.account AND a.holder = m.address AND a.parent = account.code('paid-capital'))
      THEN coalesce(s.account::text, 'none') || ' is no capital account of the member''s under ' || coalesce(account.code('paid-capital')::text, 'none') || '. Subscribe on the account opened for them.'
    WHEN (
      SELECT count(*) <> 2 OR count(DISTINCT l.account) <> 2 OR bool_or(cella.minor(l.amount) <> cella.minor(s.amount))
        OR count(*) FILTER (WHERE (l.account = transaction.code('capital-called') AND l.side = 'debit') OR (l.account = transaction.code('capital-unpaid') AND l.side = 'credit')) <> 2
      FROM transaction.lines l WHERE l.entry = x.entry
    ) THEN coalesce(x.entry::text, 'none') || ' is not a subscription of ' || coalesce(cella.minor(s.amount)::text, 'none') || ' cents: ' || coalesce(transaction.code('capital-called')::text, 'none') || ' debited and ' || coalesce(transaction.code('capital-unpaid')::text, 'none') || ' credited by it, nothing else. Post the subscription alone.'
  END
  FROM (SELECT payload ->> 'member' AS member, payload ->> 'entry' AS entry, payload ->> 'account' AS account) x
  LEFT JOIN membership.roster m ON m.address = x.member
  LEFT JOIN account.adopted t ON t.id = account.capital_for(cella.verdict_date())
  LEFT JOIN account_membership_transaction.subscription s ON s.member = x.member;
END;

-- What an associate who leaves withdrew, once: the entry that moved their
-- capital to 4567 and cancelled what they had not paid.
CREATE TABLE account_membership_transaction.withdrawal (
  circle text NOT NULL DEFAULT circle.assembly() REFERENCES circle.circle,
  member text PRIMARY KEY,
  entry text NOT NULL UNIQUE
);
COMMENT ON TABLE account_membership_transaction.withdrawal IS 'record: a capital line, an associate''s withdrawal of their capital';

-- Whether the withdrawal that follows a member's exit has anything to do:
-- terms govern the day they exited, nothing is drawn up for them yet, and
-- their capital accounts hold something or they owe some of their
-- subscription. It runs as its owner, since whoever closed the motion may
-- read no colleague's capital, and says no more than whether.
CREATE FUNCTION account_membership_transaction.holds(member text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, pg_temp
BEGIN ATOMIC
  SELECT account.capital_for((SELECT m.exited FROM membership.roster m WHERE m.address = holds.member)) IS NOT NULL
    AND NOT EXISTS (SELECT FROM account_membership_transaction.withdrawal w WHERE w.member = holds.member)
    AND NOT EXISTS (SELECT FROM account_membership_transaction.repayment r WHERE r.member = holds.member)
    AND (
      EXISTS (SELECT FROM account_membership_transaction.called c WHERE c.member = holds.member AND c.unpaid > 0)
      OR coalesce((
        SELECT sum(CASE l.side WHEN 'credit' THEN cella.minor(l.amount) ELSE -cella.minor(l.amount) END)
        FROM transaction.lines l JOIN account.accounts a ON a.code = l.account
        WHERE a.holder = holds.member AND a.parent = account.code('paid-capital')
      ), 0) > 0
    );
END;

REVOKE EXECUTE ON FUNCTION account_membership_transaction.holds(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION account_membership_transaction.holds(text) TO cella_app;

-- account:capital:withdraw, account:own:withdraw — an associate who left has their capital
-- withdrawn, by the write that follows their exit, and as their own only
-- where they withdrew by their right, so an excluded associate's capital
-- moves only through the motion that excluded them: this write made their
-- one withdrawal; their capital accounts hold nothing after it, what they
-- held credited to 4567; what they had not paid is cancelled, 1012 debited
-- and 4562 credited by what the subscription records cancelled; the entry
-- posts nothing else; and its repayments add up to what it credits 4567,
-- as many as the terms governing the day they exited say, whatever day
-- the withdrawal settles; and their capital accounts are of one circle,
-- the circle the payload names, which the guards of power and enabling
-- judge it over: a withdrawal changes accounts of one circle, so the
-- circle it names covers them all.
CREATE FUNCTION account_membership_transaction.withdraws(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN m.address IS NULL THEN 'no such member. Name a member who left.'
    WHEN m.status <> 'exited'
      THEN 'the member is ' || coalesce(m.status::text, 'none') || ', and only the capital of a member who left is withdrawn. Withdraw it once they have left.'
    WHEN cella.action() = 'account:own:withdraw' AND m.exit IS DISTINCT FROM 'withdrew'
      THEN 'the member left by exclusion, not by their own withdrawal. Withdraw their capital by account:capital:withdraw, citing the motion that excluded them.'
    WHEN t.id IS NULL
      THEN 'no terms govern the day they exited, ' || coalesce(m.exited::text, 'none') || '. Adopt capital terms for that day.'
    WHEN w.member IS NULL OR w.entry IS DISTINCT FROM x.entry
      THEN coalesce(x.entry::text, 'none') || ' is not the member''s withdrawal. Make their one withdrawal by this write.'
    WHEN EXISTS (
      SELECT FROM account.accounts a WHERE a.holder = m.address AND a.parent = account.code('paid-capital') AND coalesce((
        SELECT sum(CASE l.side WHEN 'credit' THEN cella.minor(l.amount) ELSE -cella.minor(l.amount) END) FROM transaction.lines l WHERE l.account = a.code
      ), 0) <> 0
    ) THEN 'the member''s capital accounts still hold capital after ' || coalesce(x.entry::text, 'none') || '. Move all they hold to ' || coalesce(transaction.code('capital-repayable')::text, 'none') || '.'
    WHEN c.unpaid NOT IN (0)
      THEN 'what the member had not paid of their subscription is not cancelled. Cancel what is left to pay.'
    WHEN e.other OR e.cancelled IS DISTINCT FROM coalesce(cella.minor(s.cancelled), 0) OR e.uncalled IS DISTINCT FROM e.cancelled
      THEN coalesce(x.entry::text, 'none') || ' is not the member''s withdrawal: their capital accounts debited and ' || coalesce(transaction.code('capital-repayable')::text, 'none') || ' credited, ' || coalesce(transaction.code('capital-unpaid')::text, 'none') || ' debited and ' || coalesce(transaction.code('capital-called')::text, 'none') || ' credited by what is cancelled, nothing else. Post the withdrawal alone.'
    WHEN e.owed > 0 AND (
      (SELECT count(*) FROM account_membership_transaction.repayment r WHERE r.member = m.address) <> t.repayments
      OR (SELECT sum(cella.minor(r.amount)) FROM account_membership_transaction.repayment r WHERE r.member = m.address) <> e.owed
    ) THEN 'the repayments drawn up for the member are not the ' || coalesce(t.repayments::text, 'none') || ' adding up to the ' || coalesce(e.owed::text, 'none') || ' cents ' || coalesce(x.entry::text, 'none') || ' owes them. Draw up the repayments the terms say.'
    WHEN (SELECT count(DISTINCT a.circle) FROM account.accounts a WHERE a.holder = m.address AND a.parent = account.code('paid-capital')) > 1
      THEN 'the member''s capital accounts are in ' || coalesce(h.circles::text, 'none') || ': a withdrawal changes accounts of one circle, so the circle it names covers them all. Keep the member''s capital accounts in one circle before withdrawing them.'
    WHEN payload ->> 'circle' IS DISTINCT FROM (SELECT min(a.circle) FROM account.accounts a WHERE a.holder = m.address AND a.parent = account.code('paid-capital'))
      THEN 'the withdrawal names ' || coalesce(x.circle::text, 'none') || ', and the member''s capital accounts are of ' || coalesce(h.circle::text, 'none') || '. Name the circle of the capital accounts it withdraws.'
  END
  FROM (SELECT payload ->> 'member' AS member, payload ->> 'entry' AS entry, payload ->> 'circle' AS circle) x
  LEFT JOIN membership.roster m ON m.address = x.member
  LEFT JOIN account.adopted t ON t.id = account.capital_for(m.exited)
  CROSS JOIN LATERAL (
    SELECT string_agg(DISTINCT a.circle, ', ' ORDER BY a.circle) AS circles, min(a.circle) AS circle
    FROM account.accounts a WHERE a.holder = m.address AND a.parent = account.code('paid-capital')
  ) h
  LEFT JOIN account_membership_transaction.withdrawal w ON w.member = x.member
  LEFT JOIN account_membership_transaction.subscription s ON s.member = x.member
  LEFT JOIN account_membership_transaction.called c ON c.member = x.member
  CROSS JOIN LATERAL (
    SELECT coalesce(sum(cella.minor(l.amount)) FILTER (WHERE l.account = transaction.code('capital-repayable') AND l.side = 'credit'), 0) AS owed,
           coalesce(sum(cella.minor(l.amount)) FILTER (WHERE l.account = transaction.code('capital-unpaid') AND l.side = 'debit'), 0) AS cancelled,
           coalesce(sum(cella.minor(l.amount)) FILTER (WHERE l.account = transaction.code('capital-called') AND l.side = 'credit'), 0) AS uncalled,
           coalesce(bool_or(NOT (
             (l.account = transaction.code('capital-repayable') AND l.side = 'credit') OR (l.account = transaction.code('capital-unpaid') AND l.side = 'debit') OR (l.account = transaction.code('capital-called') AND l.side = 'credit')
             OR (l.side = 'debit' AND EXISTS (SELECT FROM account.accounts a WHERE a.code = l.account AND a.holder = x.member AND a.parent = account.code('paid-capital')))
           )), false) AS other
    FROM transaction.lines l WHERE l.entry = x.entry
  ) e;
END;

INSERT INTO cella.guard (op, fn, owner) VALUES
  ('account:capital:subscribe', 'account_membership_transaction.subscribes(jsonb)', 'account-membership-transaction'),
  ('account:capital:withdraw', 'account_membership_transaction.withdraws(jsonb)', 'account-membership-transaction'),
  ('account:own:withdraw', 'account_membership_transaction.withdraws(jsonb)', 'account-membership-transaction');

-- withdraws reads the member the payload names, on an associate's own
-- withdrawal the actor: a member is no end, as a person is
-- (architecture/grafts.md, "Permission propagation"). It reads the entry the
-- withdrawal posted too, which it does not register: an associate's own
-- withdrawal is every person's right, and which power posting its entry
-- asks is the operator's to rule, so tools/guarded.mjs lists it.
SELECT circle_person.register_unbound('account:own:withdraw', 'member', 'account-membership-transaction');

GRANT SELECT ON account_membership_transaction.withdrawal TO cella_app, cella_guards;
GRANT INSERT ON account_membership_transaction.withdrawal TO cella_app;
