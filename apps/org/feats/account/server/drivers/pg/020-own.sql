-- Whose record each of account's own ops concerns, read from its payload
-- alone (`circle.lets_own`): core's guard on the op's power judges it, so
-- a right, or a mandate scoped `holder`, covers the actor's own capital
-- alone. The other capital ops' payloads name their member only in the
-- account-membership grafts, which register theirs there.

-- account:own:freeze concerns the holder the payload names.
CREATE FUNCTION account.whose_holder(payload jsonb) RETURNS text LANGUAGE sql IMMUTABLE RETURN payload ->> 'holder';

SELECT circle.lets_own('account:own:freeze', 'account.whose_holder(jsonb)', 'account');
