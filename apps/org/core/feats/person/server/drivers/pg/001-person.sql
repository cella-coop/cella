CREATE SCHEMA person;

-- Someone the org knows, by the address they sign with, for good: their
-- name and how to reach them. Whether they are a member is membership's,
-- whether they work for the org employment's; a person holds neither
-- until one of them says so. Its kind is a person's or an agent's, an AI
-- acting for its operator, set as it comes in and never changed.
-- `discloses` is whether they opted in, by their own write, so open
-- books' disclosure rule binds their own figures though they stood
-- outside the electorate of the motion that adopted it; off until they do.
CREATE TABLE person.person (
  circle text NOT NULL,
  address text PRIMARY KEY,
  kind text NOT NULL DEFAULT 'person' CHECK (kind IN ('person', 'agent')),
  name text NOT NULL,
  email text,
  phone text,
  discloses boolean NOT NULL DEFAULT false
);

-- Each guard's WHENs are person's rules, shared/models/rules.ts,
-- compiled by its driver; _tests/conformance.test.ts holds them equal.

-- person:person:profile — the profile is of a person the org knows.
-- Whose it is the op registers (circle-person's `008-own.sql`), and core's guard on its
-- power judges it: a right, or a mandate scoped holder, covers the
-- actor's own profile alone.
CREATE FUNCTION person.own_profile(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN x.address IS NULL THEN 'no such person. Name a person the org knows.'
  END
  FROM (SELECT payload ->> 'person' AS address) p
  LEFT JOIN person.person x ON x.address = p.address;
END;

INSERT INTO cella.guard (op, fn, owner) VALUES ('person:person:profile', 'person.own_profile(jsonb)', 'person');

-- person:person:disclose — a person opts their own figures in or out of
-- open books' disclosure rule, and no one else's: no mandate, motion or
-- role opts in for them. The op registers whose figures they are
-- (circle-person's `008-own.sql`), and this guard still refuses anyone but that person:
-- opting in is their own consent, which no power gives.
CREATE FUNCTION person.own_disclosure(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN p.person IS DISTINCT FROM cella.actor() THEN 'a person opts their own figures in or out of open books'' disclosure rule alone. Sign in as the person whose figures they are: no mandate, motion or role opts in for them.'
  END
  FROM (SELECT payload ->> 'person' AS person) p;
END;

INSERT INTO cella.guard (op, fn, owner) VALUES ('person:person:disclose', 'person.own_disclosure(jsonb)', 'person');

GRANT USAGE ON SCHEMA person TO cella_app, cella_guards;
GRANT SELECT, INSERT ON person.person TO cella_app;
GRANT UPDATE (name, email, phone, discloses) ON person.person TO cella_app;
GRANT SELECT ON person.person TO cella_guards;
