-- Naming the contact a project is for is running the project, so it needs
-- manage-project; the membership feat's guard checks that the actor
-- holds it.
INSERT INTO cella.power (op, power, amount, owner) VALUES
  ('contact-project:project:link', 'manage-project', NULL, 'contact-project');

-- A link binds its contact too, so it needs edit-contact over the
-- contact's circle as well: the contact's owning circle, read through
-- contact's published query, `contact.named`, by the id the payload's
-- `contact` names, null where there is none. circle-person's guard
-- judges the project's circle first, then this one.
CREATE FUNCTION contact_project.bound(contact text) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT c.circle FROM contact.named c WHERE c.id = bound.contact;
END;

SELECT circle_person.register_binding('contact-project:project:link', 'contact', 'contact_project.bound(text)', 'edit-contact', 'contact-project');
