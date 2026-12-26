-- Whether an address is a person the org knows: everyone who signs is,
-- for good. It is who holds what the law gives a person over their own,
-- the one grantee no circle holds (`person`), where core's graft joining
-- the circles to the people asks it (`circle_person.holds`): this core
-- knows no kind of person but the person every kind nests in.
CREATE FUNCTION person.known(address text, day date) RETURNS boolean
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT EXISTS (SELECT FROM person.person p WHERE p.address = known.address);
END;
