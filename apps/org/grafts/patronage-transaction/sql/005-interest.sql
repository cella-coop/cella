-- patronage:distribution:approve — this guard stays registered and
-- refuses nothing: the cap on the interest on capital is
-- account-membership-patronage-transaction's, which sees the capital's
-- terms that hold its rate. A graft does not delete what it registered.
CREATE OR REPLACE FUNCTION patronage_transaction.interest(payload jsonb) RETURNS text
LANGUAGE sql STABLE
RETURN NULL;
