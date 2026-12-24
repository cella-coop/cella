-- Every contact op on a contact that exists judges its power
-- over that contact's own circle, read from the contact
-- itself by `contact.owning`, the body's save's, never over a
-- circle its payload names: core's guard on the power reads it
-- (`circle_person.register_owning`), so a payload naming another
-- circle is refused where the actor holds no power over the contact's.
SELECT circle_person.register_owning(op, 'contact.owning(jsonb)', 'contact')
FROM unnest(ARRAY['contact:contact:archive', 'contact:contact:update', 'contact:contact:erase']) AS op;
