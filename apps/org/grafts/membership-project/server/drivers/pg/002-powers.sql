-- Granting a share of a budget is setting how it is spent, so it needs
-- set-budget, capped by the mandate's limit for the share's amount; the
-- membership feat's guard checks that the actor holds it.
INSERT INTO cella.power (op, power, amount, owner) VALUES
  ('membership-project:project:share', 'set-budget', 'amount', 'membership-project');

-- Setting a project's members is managing it, so it needs manage-project;
-- the membership feat's guard checks that the actor holds it.
INSERT INTO cella.power (op, power, amount, owner) VALUES
  ('membership-project:project:place', 'manage-project', NULL, 'membership-project');

-- A placing and a share bind no record past their project but a member,
-- which is no end, as a person is: neither registers an end, and each is
-- judged over the project's circle alone (architecture/grafts.md, "Permission
-- propagation").
SELECT circle_person.register_unbound('membership-project:project:place', 'lead', 'membership-project');
SELECT circle_person.register_unbound('membership-project:project:place', 'members', 'membership-project');
SELECT circle_person.register_unbound('membership-project:project:share', 'member', 'membership-project');
