-- The contact-project graft's analytical contract: which contact commissioned
-- each project, and each end's circle, the project's and the contact's.
CREATE VIEW contact_project.commissions AS
SELECT c.project, c.contact, p.circle, k.circle AS contact_circle
FROM contact_project.commission c
JOIN project.projects p ON p.id = c.project
JOIN contact.contacts k ON k.id = c.contact;
COMMENT ON VIEW contact_project.commissions IS 'audience: scoped by circle';
