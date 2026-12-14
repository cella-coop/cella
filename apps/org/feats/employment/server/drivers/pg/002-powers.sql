-- The power a hire needs; the membership feat's guard checks that the
-- actor holds it. A hire commits the coop to a contract, so it is the
-- manager's, with no limit: what a salary costs is the payslip feat's.
INSERT INTO cella.power (op, power, amount, owner) VALUES
  ('employment:worker:hire', 'hire-worker', NULL, 'employment');

-- A worker is the root's: a hire names no circle, its row the assembly's.
SELECT circle.register_rootward('employment:worker:hire', 'employment');
