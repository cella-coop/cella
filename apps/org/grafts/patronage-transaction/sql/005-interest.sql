-- The cap on the interest on capital moves to
-- account-membership-patronage-transaction, which sees the capital's
-- terms that now hold its rate. A graft does not delete what it
-- registered, so this guard, made by 002-interest.sql, which has run,
-- stays registered and refuses nothing.
CREATE OR REPLACE FUNCTION patronage_transaction.interest(payload jsonb) RETURNS text
LANGUAGE sql STABLE
RETURN NULL;
