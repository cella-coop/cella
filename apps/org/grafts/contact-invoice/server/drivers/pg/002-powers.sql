-- Linking an invoice to the contact it bills is invoicing, so it needs
-- issue-invoice; the membership feat's guard checks that the actor
-- holds it.
INSERT INTO cella.power (op, power, amount, owner) VALUES
  ('contact-invoice:billing:link', 'issue-invoice', NULL, 'contact-invoice');

-- A link binds its contact too, so it needs edit-contact over the
-- contact's circle as well: the contact's owning circle, read through
-- contact's published query, `contact.named`, by the id the payload's
-- `contact` names, null where there is none. circle-person's guard
-- judges the invoice's circle first, then this one.
CREATE FUNCTION contact_invoice.bound(contact text) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT c.circle FROM contact.named c WHERE c.id = bound.contact;
END;

SELECT circle_person.register_binding('contact-invoice:billing:link', 'contact', 'contact_invoice.bound(text)', 'edit-contact', 'contact-invoice');
