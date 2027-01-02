-- Whose record account:capital:spread concerns, read from its payload
-- alone (`circle.lets_own`): core's guard on its power, `spread-capital`,
-- judges it, so a right, or a mandate scoped `holder`, covers the actor's
-- own subscription alone. The op is account's, whose payload names the
-- member only here, so this graft registers it.

-- account:capital:spread concerns the member the payload names.
CREATE FUNCTION account_membership_payslip_transaction.whose(payload jsonb) RETURNS text LANGUAGE sql IMMUTABLE RETURN payload ->> 'member';

SELECT circle.lets_own('account:capital:spread', 'account_membership_payslip_transaction.whose(jsonb)', 'account-membership-payslip-transaction');
