-- The membership-project graft's analytical contract: the shares of each
-- project's pot granted to members.
CREATE VIEW membership_project.shares AS
SELECT s.id, s.project, s.member, cella.minor(s.amount) AS amount, s.granted, s.circle, s.currency::text AS currency
FROM membership_project.share s;
COMMENT ON VIEW membership_project.shares IS 'audience: scoped by circle';
COMMENT ON COLUMN membership_project.shares.amount IS 'money: currency';
