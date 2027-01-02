-- Whose record each op this graft handles on a member's own capital
-- concerns, read from its payload alone (`circle.lets_own`): core's guard
-- on the op's power judges it, so a right, or a mandate scoped `holder`,
-- covers the actor's own alone. The ops are account's, whose payloads
-- name the member only here, so this graft registers them.

-- account:account:draw and account:own:withdraw concern the member the
-- payload names.
CREATE FUNCTION account_membership_transaction.whose(payload jsonb) RETURNS text LANGUAGE sql IMMUTABLE RETURN payload ->> 'member';

SELECT circle.lets_own('account:account:draw', 'account_membership_transaction.whose(jsonb)', 'account-membership-transaction');
SELECT circle.lets_own('account:own:withdraw', 'account_membership_transaction.whose(jsonb)', 'account-membership-transaction');
