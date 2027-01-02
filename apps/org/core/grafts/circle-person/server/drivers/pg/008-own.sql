-- Whose record each of core person's ops concerns, read from its payload
-- alone (`circle.lets_own`): person may not name circle's schema, so the
-- core graft joining them registers it. A revocation names only its
-- device's key, so it registers its record as its actor's own.

-- person:person:profile and :disclose concern the person the payload names.
CREATE FUNCTION circle_person.whose_person(payload jsonb) RETURNS text LANGUAGE sql IMMUTABLE RETURN payload ->> 'person';
SELECT circle.lets_own('person:person:profile', 'circle_person.whose_person(jsonb)', 'circle-person');
SELECT circle.lets_own('person:person:disclose', 'circle_person.whose_person(jsonb)', 'circle-person');

-- person:person:forget concerns the subject its erasure names.
CREATE FUNCTION circle_person.whose_erasure(payload jsonb) RETURNS text LANGUAGE sql IMMUTABLE RETURN payload -> 'erasure' -> '$erasure' ->> 'subject';
SELECT circle.lets_own('person:person:forget', 'circle_person.whose_erasure(jsonb)', 'circle-person');

-- person:device:enrol concerns the person whose address the device is for.
CREATE FUNCTION circle_person.whose_device(payload jsonb) RETURNS text LANGUAGE sql IMMUTABLE RETURN payload ->> 'address';
SELECT circle.lets_own('person:device:enrol', 'circle_person.whose_device(jsonb)', 'circle-person');

-- person:device:revoke names only its device's key, whose person person's
-- guard holds to the actor's own, so it registers its record as its
-- actor's (`circle.lets_actor_own`), as tools/whose.mjs lists it.
SELECT circle.lets_actor_own('person:device:revoke', 'circle-person');

-- This graft's own ops on an agent name only the agent, its device or its
-- mandate, whose answering person this graft's guard holds to the actor.
SELECT circle.lets_actor_own(op, 'circle-person')
FROM unnest(ARRAY['circle-person:agent:add', 'circle-person:device:enrol', 'circle-person:device:unenrol',
  'circle-person:mandate:grant', 'circle-person:mandate:renew', 'circle-person:mandate:revoke']) AS op;
