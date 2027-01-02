-- The power each person write needs. Keeping one's profile and devices is
-- every person's right, over what is their own: core's guard on every
-- power checks the actor holds it, over the person each op but a
-- revocation registers (circle-person's `008-own.sql`); person.own_disclosure checks a
-- disclosure is the person's own, and person.revokes that a revoked
-- device is. Recovery from guardian shares is not built, and registers
-- its power when it is.
INSERT INTO cella.power (op, power, amount, owner) VALUES
  ('person:person:profile', 'keep-profile', NULL, 'person'),
  ('person:person:disclose', 'keep-profile', NULL, 'person'),
  ('person:person:forget', 'keep-profile', NULL, 'person'),
  ('person:device:enrol', 'keep-devices', NULL, 'person'),
  ('person:device:revoke', 'keep-devices', NULL, 'person');
