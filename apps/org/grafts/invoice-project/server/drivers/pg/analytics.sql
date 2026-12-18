-- The invoice-project graft's analytical contract: which project each
-- invoice charges, and each end's circle, the invoice's and the
-- project's.
CREATE VIEW invoice_project.charges AS
SELECT c.invoice, c.project, i.circle, p.circle AS project_circle
FROM invoice_project.charge c
JOIN invoice.invoices i ON i.id = c.invoice
JOIN project.projects p ON p.id = c.project;
COMMENT ON VIEW invoice_project.charges IS 'audience: scoped by circle';

-- What each project invoiced, net of VAT and of its voided invoices, in
-- the base's minor units. The reports are in the base until foreign
-- exchange is built, so it sums the invoices in the base alone, never
-- unlike currencies; `invoiced` holds each currency's.
CREATE VIEW invoice_project.totals AS
SELECT c.project, coalesce(sum(i.net) FILTER (WHERE i.voided IS NULL), 0)::bigint AS net
FROM invoice_project.charge c
JOIN invoice.invoices i ON i.id = c.invoice
WHERE i.currency = cella.base()
GROUP BY c.project;
COMMENT ON VIEW invoice_project.totals IS 'audience: shared by project';

-- What each project invoiced, net of VAT and of its voided invoices, per
-- currency, never one sum of unlike currencies, which a project's page
-- reads through the port. It reads invoice's contract, `invoice.invoices`,
-- never its table. An invoice's net is no person's figure, so the sum is
-- counted by no one, and every reader reads it whole, with no floor.
CREATE VIEW invoice_project.invoiced AS
SELECT c.project, i.currency, coalesce(sum(i.net) FILTER (WHERE i.voided IS NULL), 0)::bigint AS net
FROM invoice_project.charge c
JOIN invoice.invoices i ON i.id = c.invoice
GROUP BY c.project, i.currency;
COMMENT ON VIEW invoice_project.invoiced IS 'audience: shared by project, currency';
COMMENT ON COLUMN invoice_project.invoiced.net IS 'money: currency';

-- Amounts held to the coop's base until foreign exchange is built, which
-- a report may sum with no currency beside them.
COMMENT ON COLUMN invoice_project.totals.net IS 'money: base';
