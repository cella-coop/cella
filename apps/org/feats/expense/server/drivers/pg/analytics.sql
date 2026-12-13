-- The expense feat's analytical contract: each expense, whose it is, its
-- category, figures and lifecycle. Its label and receipt are personal and
-- are not shared.
CREATE VIEW expense.expenses AS
SELECT e.id, e.member, e.day, e.category, cella.minor(e.net) AS net, cella.minor(e.vat) AS vat,
       e.status, e.submitted, e.decided, e.reimbursed, e.circle, e.currency::text AS currency
FROM expense.expense e;
COMMENT ON VIEW expense.expenses IS 'audience: scoped by circle and member';
COMMENT ON COLUMN expense.expenses.net IS 'money: currency';
COMMENT ON COLUMN expense.expenses.vat IS 'money: currency';
