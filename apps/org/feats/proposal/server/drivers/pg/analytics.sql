-- The proposal feat's analytical contract: each proposal, its state and
-- its days.
CREATE VIEW proposal.proposals AS
SELECT p.id, p.title, p.state, p.created, p.opened, p.ended, p.circle
FROM proposal.proposal p;
COMMENT ON VIEW proposal.proposals IS 'audience: scoped by circle';
COMMENT ON COLUMN proposal.proposals.title IS 'personal: a proposal''s title, which may name a person';
