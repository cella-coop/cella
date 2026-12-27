-- How each action that writes core person's schema applies to the
-- state before it (architecture/commands.md, "Folds"): its own, and those of the
-- feats that enter a person or enrol a device through it. Each
-- takes its ids and its day from the entry, and a personal value as its
-- commitment (`cella.commits`).

-- person:device:enrol: the device its entry names, in the algorithm it names,
-- enrolled on the entry's day by the device that signed it, under the
-- label it carries; an entry enrolling none, a key enrolled already,
-- folds none.
CREATE FUNCTION person.fold_enrol(entry jsonb) RETURNS void
LANGUAGE plpgsql AS $$
DECLARE
  p jsonb := entry -> 'payload';
BEGIN
  IF nullif(p ->> 'enrolled', '') IS NOT NULL THEN
    INSERT INTO person.device (key, alg, address, label, enrolled, enrolled_by)
    VALUES (decode(p ->> 'key', 'hex'), p ->> 'alg', p ->> 'address', cella.commits('person.device.label', p ->> 'address', (entry ->> 'n')::bigint, p -> 'label'),
            (entry ->> 'date')::date, decode(p ->> 'by', 'hex'));
  END IF;
END
$$;

-- person:device:revoke, and circle-person:device:unenrol of an agent's
-- device: the device its entry names is revoked on the
-- entry's day; one revoked already, an entry naming no day, stays as it
-- was.
CREATE FUNCTION person.fold_revoke(entry jsonb) RETURNS void
LANGUAGE plpgsql AS $$
DECLARE
  p jsonb := entry -> 'payload';
BEGIN
  IF nullif(p ->> 'revoked', '') IS NOT NULL THEN
    UPDATE person.device SET revoked = (entry ->> 'date')::date WHERE key = decode(p ->> 'key', 'hex') AND revoked IS NULL;
  END IF;
END
$$;

-- person:person:profile: each field its entry names takes the value it
-- commits to.
CREATE FUNCTION person.fold_profile(entry jsonb) RETURNS void
LANGUAGE plpgsql AS $$
DECLARE
  p jsonb := entry -> 'payload';
  who text := p ->> 'person';
  n bigint := (entry ->> 'n')::bigint;
BEGIN
  UPDATE person.person SET
    name = CASE WHEN jsonb_exists(p -> 'fields', 'name') THEN cella.commits('person.person.name', who, n, p -> 'values' -> 'name') ELSE name END,
    email = CASE WHEN jsonb_exists(p -> 'fields', 'email') THEN cella.commits('person.person.email', who, n, p -> 'values' -> 'email') ELSE email END,
    phone = CASE WHEN jsonb_exists(p -> 'fields', 'phone') THEN cella.commits('person.person.phone', who, n, p -> 'values' -> 'phone') ELSE phone END
  WHERE address = who;
END
$$;

-- person:person:disclose: the person its entry names opts their own
-- figures in or out of open books' disclosure rule, as its `discloses`
-- says; the entry carries the flag and no figure.
CREATE FUNCTION person.fold_disclose(entry jsonb) RETURNS void
LANGUAGE plpgsql AS $$
DECLARE
  p jsonb := entry -> 'payload';
BEGIN
  UPDATE person.person SET discloses = (p ->> 'discloses')::boolean WHERE address = p ->> 'person';
END
$$;

-- person:person:forget changes no row of its own: its erasure folds as
-- the notary carried it out (`cella.fold_erasures`).
CREATE FUNCTION person.fold_forget(entry jsonb) RETURNS void
LANGUAGE plpgsql AS $$
BEGIN
  NULL;
END
$$;

-- membership:member:invite and employment:worker:hire enter a person new
-- to the scope, whose entry then carries their name's commitment; one
-- the scope knew already is left as they were: an invitation carries it
-- as its `name`, a hire, whose `name` is the worker's, as `entered`.
CREATE FUNCTION person.fold_entering(entry jsonb) RETURNS void
LANGUAGE plpgsql AS $$
DECLARE
  p jsonb := entry -> 'payload';
  who text := coalesce(p ->> 'member', p ->> 'worker');
  named jsonb := CASE WHEN entry ->> 'op' = 'membership:member:invite' THEN p -> 'name' ELSE p -> 'entered' END;
BEGIN
  IF named IS NOT NULL THEN
    INSERT INTO person.person (address, name)
    VALUES (who, cella.commits('person.person.name', who, (entry ->> 'n')::bigint, named));
  END IF;
END
$$;

-- membership:member:accept and employment:worker:hire enrol a first
-- device, and circle-person:device:enrol an agent's device, by the key
-- their entry carries and its label's commitment, an acceptance's as its
-- `device`, a hire's and an agent's as its `label`, on the day, enrolled
-- by no device. An agent's names its algorithm; a first device is a
-- browser's, which makes it in Ed25519, and its entry names none.
CREATE FUNCTION person.fold_enrolling(entry jsonb) RETURNS void
LANGUAGE plpgsql AS $$
DECLARE
  p jsonb := entry -> 'payload';
  who text := coalesce(p ->> 'member', p ->> 'worker', p ->> 'agent');
BEGIN
  INSERT INTO person.device (key, alg, address, label, enrolled)
  VALUES (decode(p ->> 'key', 'hex'), CASE entry ->> 'op' WHEN 'circle-person:device:enrol' THEN p ->> 'alg' ELSE 'ed25519' END, who,
          cella.commits('person.device.label', who, (entry ->> 'n')::bigint, p -> CASE entry ->> 'op' WHEN 'membership:member:accept' THEN 'device' ELSE 'label' END),
          (entry ->> 'date')::date);
END
$$;

-- circle-person:agent:add, whose fold, core's graft's, calls it before it
-- writes the agent's operator: the agent its entry names, of kind
-- `agent`, by its name's commitment, in the owning circle its `circle`
-- names, or by the column's default where it names none.
CREATE FUNCTION person.fold_agent(entry jsonb) RETURNS void
LANGUAGE plpgsql AS $$
DECLARE
  p jsonb := entry -> 'payload';
  who text := p ->> 'agent';
  named text := cella.commits('person.person.name', p ->> 'agent', (entry ->> 'n')::bigint, p -> 'name');
BEGIN
  IF p ->> 'circle' IS NULL THEN
    INSERT INTO person.person (address, kind, name) VALUES (who, 'agent', named);
  ELSE
    INSERT INTO person.person (circle, address, kind, name) VALUES (p ->> 'circle', who, 'agent', named);
  END IF;
END
$$;

-- employment:worker:hire enters a person and enrols their first device.
CREATE FUNCTION person.fold_hire(entry jsonb) RETURNS void
LANGUAGE plpgsql AS $$
BEGIN
  PERFORM person.fold_entering(entry);
  PERFORM person.fold_enrolling(entry);
END
$$;

-- contact:contact:add enters a person contact new to the scope, whose
-- entry then carries, as `entered`, the commitments to their name and
-- to the email and phone it gave; a company, or a person the scope knew
-- already, carries none and enters no one.
CREATE FUNCTION person.fold_contact(entry jsonb) RETURNS void
LANGUAGE plpgsql AS $$
DECLARE
  p jsonb := entry -> 'payload';
  who text := p -> 'values' ->> 'person';
  n bigint := (entry ->> 'n')::bigint;
BEGIN
  IF p -> 'entered' IS NOT NULL THEN
    INSERT INTO person.person (address, name, email, phone)
    VALUES (who, cella.commits('person.person.name', who, n, p -> 'entered' -> 'name'),
            cella.commits('person.person.email', who, n, p -> 'entered' -> 'email'),
            cella.commits('person.person.phone', who, n, p -> 'entered' -> 'phone'));
  END IF;
END
$$;

SELECT cella.lets_fold('person:device:enrol', 1, 'person.fold_enrol(jsonb)', 'person');
SELECT cella.lets_fold('person:device:revoke', 1, 'person.fold_revoke(jsonb)', 'person');
SELECT cella.lets_fold('person:person:profile', 1, 'person.fold_profile(jsonb)', 'person');
SELECT cella.lets_fold('person:person:disclose', 1, 'person.fold_disclose(jsonb)', 'person');
SELECT cella.lets_fold('person:person:forget', 1, 'person.fold_forget(jsonb)', 'person');
SELECT cella.lets_fold('membership:member:invite', 1, 'person.fold_entering(jsonb)', 'person');
SELECT cella.lets_fold('membership:member:accept', 1, 'person.fold_enrolling(jsonb)', 'person');
SELECT cella.lets_fold('employment:worker:hire', 1, 'person.fold_hire(jsonb)', 'person');
SELECT cella.lets_fold('circle-person:device:enrol', 1, 'person.fold_enrolling(jsonb)', 'person');
SELECT cella.lets_fold('circle-person:device:unenrol', 1, 'person.fold_revoke(jsonb)', 'person');
SELECT cella.lets_fold('contact:contact:add', 1, 'person.fold_contact(jsonb)', 'person');

-- The version of each domain event person's commands make, which the
-- notary stamps on each of their entries (architecture/record-changes.md, "Domain
-- events over time"). A forget makes none: its erasure is `erased`,
-- which a replay makes from its `$erasure`. The feats whose writes enter
-- a person or enrol a first device register `entered` and `enrolled`
-- for their own ops, in their own SQL.
SELECT cella.lets_version('person:person:profile', 'profiled', 1);
SELECT cella.lets_version('person:person:disclose', 'disclosed', 1);
SELECT cella.lets_version('person:device:enrol', 'enrolled', 2);
SELECT cella.lets_version('person:device:revoke', 'revoked', 1);
