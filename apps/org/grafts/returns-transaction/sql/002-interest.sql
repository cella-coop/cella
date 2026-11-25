-- returns:distribution:approve — this guard stays registered and
-- refuses nothing: the cap on the interest on capital is
-- account-membership-returns-transaction's, which sees the capital's
-- terms that hold its rate. A graft does not delete what it registered.
CREATE FUNCTION returns_transaction.interest(payload jsonb) RETURNS text
LANGUAGE sql STABLE
RETURN NULL;

INSERT INTO cella.guard (op, fn, owner) VALUES
  ('returns:distribution:approve', 'returns_transaction.interest(jsonb)', 'returns-transaction');
