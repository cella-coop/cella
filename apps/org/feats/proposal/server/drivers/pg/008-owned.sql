-- Every proposal op on a proposal that exists judges its power
-- over that proposal's own circle, read from the proposal
-- itself by `proposal.owning`, the body's save's, never over a
-- circle its payload names: core's guard on the power reads it
-- (`circle_person.register_owning`), so a payload naming another
-- circle is refused where the actor holds no power over the proposal's.
SELECT circle_person.register_owning(op, 'proposal.owning(jsonb)', 'proposal')
FROM unnest(ARRAY['proposal:proposal:publish', 'proposal:proposal:revise', 'proposal:proposal:withdraw', 'proposal:author:add']) AS op;
