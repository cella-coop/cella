-- A correction keeps the books, as a post does, so it needs record-entry;
-- what it may do to a cash account is the account-transaction graft's guard.
INSERT INTO cella.power (op, power, amount, owner) VALUES
  ('transaction:transaction:adjust', 'record-entry', NULL, 'transaction');

-- A correcting entry is an entry of the coop's books, the root's: it names
-- no circle, its row the assembly's.
SELECT circle.register_rootward('transaction:transaction:adjust', 'transaction');
