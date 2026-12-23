-- Every op on an agent that exists judges its power over that agent's
-- own circle, its operator's, read from the agent's operator row
-- itself, never over a circle its payload names (`register_owning`),
-- so a payload naming another circle is refused where the actor
-- holds no power over the agent's. Adding an agent makes one, and
-- is judged over the circle its payload names.

-- circle-person:device:enrol and unenrol, and mandate:grant, renew and
-- revoke: the owning circle of the agent the payload's `agent` names.
CREATE FUNCTION circle_person.owning_agent(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT r.circle FROM circle_person.operator r WHERE r.agent = (owning_agent.payload ->> 'agent');
END;

SELECT circle_person.register_owning(op, 'circle_person.owning_agent(jsonb)', 'circle-person')
FROM unnest(ARRAY['circle-person:device:enrol', 'circle-person:device:unenrol', 'circle-person:mandate:grant', 'circle-person:mandate:renew', 'circle-person:mandate:revoke']) AS op;

-- Person's ops on a person or a device that exists, which core's person,
-- using no other core feat, registers none of: each judged over that
-- record's own circle, read from the record itself, so a payload naming
-- another circle is refused as any is. Enrolling a device makes one.

-- person:person:profile, disclose and forget: the owning circle of the
-- person the payload's `person` names.
CREATE FUNCTION circle_person.owning_person(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT r.circle FROM person.person r WHERE r.address = (owning_person.payload ->> 'person');
END;

SELECT circle_person.register_owning(op, 'circle_person.owning_person(jsonb)', 'circle-person')
FROM unnest(ARRAY['person:person:profile', 'person:person:disclose', 'person:person:forget']) AS op;

-- person:device:revoke: the owning circle of the device the payload's
-- `key` names, in hex.
CREATE FUNCTION circle_person.owning_device(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT r.circle FROM person.device r WHERE r.key = decode(owning_device.payload ->> 'key', 'hex');
END;

SELECT circle_person.register_owning('person:device:revoke', 'circle_person.owning_device(jsonb)', 'circle-person');
