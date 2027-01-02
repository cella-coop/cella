-- The power each member write without a motion needs; the
-- membership feat's guard checks that the actor holds it.
-- Admission, suspension and exclusion are decided, and a profile is the
-- member's own, so none of them is here. A withdrawal is the member's
-- own right, `withdraw-membership`, held as every person's, since the
-- write ends the membership on its own verdict date. An erasure is the
-- right of one who has left, `erase-own-data`, held as every person's,
-- since they are a member no longer. An application is an employee's
-- right, `apply-membership`. Each op registers whose record it concerns
-- (023-own.sql), so a right covers only the actor's own.
INSERT INTO cella.power (op, power, amount, owner) VALUES
  ('membership:member:invite', 'invite-member', NULL, 'membership'),
  ('membership:member:apply', 'apply-membership', NULL, 'membership'),
  ('membership:member:withdraw', 'withdraw-membership', NULL, 'membership'),
  ('membership:member:erase', 'erase-own-data', NULL, 'membership');
