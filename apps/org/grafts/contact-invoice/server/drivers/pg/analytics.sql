-- The contact-invoice graft's analytical contract: which contact each
-- invoice is billed to, and each end's circle, the invoice's and the
-- contact's.
CREATE VIEW contact_invoice.billings AS
SELECT b.invoice, b.contact, i.circle, c.circle AS contact_circle
FROM contact_invoice.billing b
JOIN invoice.invoices i ON i.id = b.invoice
JOIN contact.contacts c ON c.id = b.contact;
COMMENT ON VIEW contact_invoice.billings IS 'audience: scoped by circle';
