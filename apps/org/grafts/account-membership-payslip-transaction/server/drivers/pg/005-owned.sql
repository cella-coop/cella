-- account:capital:spread, which this graft handles, judges its
-- power over the circle of the capital account the member's
-- call is on, read from it as its handler reads it, never over
-- a circle its payload names: core's guard on the power reads it
-- (`circle_person.register_owning`), so a payload naming another
-- circle is refused where the actor holds no power over the account's.
CREATE FUNCTION account_membership_payslip_transaction.owning_call(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT a.circle FROM account_membership_transaction.called c
  JOIN account.accounts a ON a.code = c.account
  WHERE c.member = (owning_call.payload ->> 'member');
END;

SELECT circle_person.register_owning('account:capital:spread', 'account_membership_payslip_transaction.owning_call(jsonb)', 'account-membership-payslip-transaction');
