-- Naming the project an invoice bills is invoicing, so it needs
-- issue-invoice; the membership feat's guard checks that the actor
-- holds it.
INSERT INTO cella.power (op, power, amount, owner) VALUES
  ('invoice-project:invoice:link', 'issue-invoice', NULL, 'invoice-project');

-- A charge binds its project too, so it needs charge-project over the
-- project's circle as well: the project's owning circle, read from the
-- project by the id the payload's `project` names, null where there is
-- none, its kind `projects`, so a project member's mandate scoped held
-- covers the project they hold the role for. circle-person's guard
-- judges the invoice's circle first, then this one.
CREATE FUNCTION invoice_project.bound(project text) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT p.circle FROM project.portfolio p WHERE p.id = bound.project;
END;

SELECT circle_person.register_binding('invoice-project:invoice:link', 'project', 'invoice_project.bound(text)', 'charge-project', 'invoice-project', 'projects');
