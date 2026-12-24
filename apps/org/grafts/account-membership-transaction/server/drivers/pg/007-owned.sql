-- Every op this graft handles on a member's capital accounts judges
-- its power over those accounts' own circle, read from them as its
-- handler reads it, never over a circle its payload names: core's
-- guard on the power reads it (`circle_person.register_owning`), so a
-- payload naming another circle is refused where the actor holds no
-- power over the accounts'. Each reads account's `account.accounts`
-- and this graft's own rows.

-- account:account:draw: the circle of the capital account the
-- member's subscription opened, else, where they hold one without,
-- the first they hold by code, as `loadDraw` reads it.
CREATE FUNCTION account_membership_transaction.owning_draw(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT a.circle FROM account.accounts a
  LEFT JOIN account_membership_transaction.subscription s ON s.account = a.code
  WHERE a.holder = (owning_draw.payload ->> 'member') AND a.parent = account.code('paid-capital')
  ORDER BY s.account IS NULL, a.code
  LIMIT 1;
END;

SELECT circle_person.register_owning('account:account:draw', 'account_membership_transaction.owning_draw(jsonb)', 'account-membership-transaction');

-- account:capital:pay: the circle of the capital account the member's
-- call is on, which the payment credits, as `loadPay` reads it.
CREATE FUNCTION account_membership_transaction.owning_call(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT a.circle FROM account_membership_transaction.called c
  JOIN account.accounts a ON a.code = c.account
  WHERE c.member = (owning_call.payload ->> 'member');
END;

SELECT circle_person.register_owning('account:capital:pay', 'account_membership_transaction.owning_call(jsonb)', 'account-membership-transaction');

-- account:capital:repay and account:own:withdraw: the circle
-- of the member's capital accounts, of one circle all, which
-- `account_membership_transaction.withdraws` holds, the first by
-- its name where they are not, as `loadRepay` and `loadLeave` read it.
CREATE FUNCTION account_membership_transaction.owning_capital(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT min(a.circle) FROM account.accounts a
  WHERE a.holder = (owning_capital.payload ->> 'member') AND a.parent = account.code('paid-capital');
END;

SELECT circle_person.register_owning(op, 'account_membership_transaction.owning_capital(jsonb)', 'account-membership-transaction')
FROM unnest(ARRAY['account:capital:repay', 'account:own:withdraw']) AS op;
