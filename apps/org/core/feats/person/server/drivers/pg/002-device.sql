-- A device, by its Ed25519 public key, under one person's address for
-- good. A first device has no `enrolled_by`; every later one names the
-- device that signed its enrolment. A revoked device stays, so what it
-- signed before still reads back.
CREATE TABLE person.device (
  circle text NOT NULL,
  key bytea PRIMARY KEY CHECK (length(key) = 32),
  address text NOT NULL,
  label text NOT NULL,
  enrolled date NOT NULL,
  enrolled_by bytea REFERENCES person.device,
  revoked date,
  CHECK (revoked IS NULL OR revoked >= enrolled)
);

CREATE INDEX ON person.device (address);

-- A device's address, key and enrolment never change, and a revocation
-- stands.
CREATE FUNCTION person.stays() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF (NEW.key, NEW.address, NEW.enrolled, NEW.enrolled_by) IS DISTINCT FROM (OLD.key, OLD.address, OLD.enrolled, OLD.enrolled_by)
    OR (OLD.revoked IS NOT NULL AND NEW.revoked IS DISTINCT FROM OLD.revoked) THEN
    RAISE EXCEPTION 'device % keeps its key, address and enrolment, and stays revoked', left(encode(OLD.key, 'hex'), 16)
      USING ERRCODE = 'triggered_action_exception';
  END IF;
  RETURN NEW;
END
$$;

CREATE TRIGGER stays BEFORE UPDATE ON person.device
  FOR EACH ROW EXECUTE FUNCTION person.stays();

-- The keyring: whether a device is a current key of the actor. The notary
-- calls it for every write, before any guard, under the log's head lock, so
-- a revocation that settled first is seen.
CREATE FUNCTION person.verifies(actor text, device bytea) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN d.key IS NULL THEN 'device ' || left(encode(x.device, 'hex'), 16) || ' is not enrolled'
    WHEN d.address <> x.actor THEN 'device ' || left(encode(x.device, 'hex'), 16) || ' signs for another person than the actor: sign with a device of the actor''s own'
    WHEN d.revoked IS NOT NULL THEN 'device ' || left(encode(x.device, 'hex'), 16) || ' was revoked on ' || to_char(d.revoked, 'YYYY-MM-DD') || ': sign with a current device'
  END
  FROM (SELECT verifies.actor AS actor, verifies.device AS device) x
  LEFT JOIN person.device d ON d.key = x.device;
END;

INSERT INTO cella.keyring (fn, owner) VALUES ('person.verifies(text, bytea)', 'person');

-- Each guard's WHENs are person's rules, shared/models/rules.ts,
-- compiled by its driver; _tests/conformance.test.ts holds them equal.

-- person:device:enrol — a person enrols a device for their own address, signed
-- by one of their current devices (the keyring has checked the signer),
-- and the device was enrolled by this write.
CREATE FUNCTION person.enrols(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN p.address IS DISTINCT FROM cella.actor() THEN 'a person enrols a device for their own address alone. Sign in as the person the device is for.'
    WHEN d.key IS NULL THEN 'no device ' || coalesce(left(p.key, 16)::text, 'none') || ' is enrolled. Enrol the device the payload names.'
    WHEN d.address <> cella.actor() OR d.enrolled_by IS DISTINCT FROM cella.device() OR d.enrolled <> cella.verdict_date()
      THEN 'device ' || coalesce(left(p.key, 16)::text, 'none') || ' was not enrolled by this write. Enrol a new device from one of your own.'
  END
  FROM (SELECT payload ->> 'address' AS address, payload ->> 'key' AS key) p
  LEFT JOIN person.device d ON encode(d.key, 'hex') = p.key;
END;

-- person:device:revoke — a person revokes one of their own devices, from
-- another, and the device was revoked by this write. Revoking another
-- person's device needs `revoke-key`, which is not built.
CREATE FUNCTION person.revokes(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN d.key IS NULL THEN 'no device ' || coalesce(left(p.key, 16)::text, 'none') || ' is enrolled. Name a device the coop holds.'
    WHEN d.address <> cella.actor() THEN 'device ' || coalesce(left(p.key, 16)::text, 'none') || ' is another person''s, and a person revokes only their own. Sign in as the person whose device it is.'
    WHEN d.revoked IS DISTINCT FROM cella.verdict_date() THEN 'device ' || coalesce(left(p.key, 16)::text, 'none') || ' was not revoked by this write. Revoke a device not yet revoked.'
  END
  FROM (SELECT payload ->> 'key' AS key) p
  LEFT JOIN person.device d ON encode(d.key, 'hex') = p.key;
END;

INSERT INTO cella.guard (op, fn, owner) VALUES
  ('person:device:enrol', 'person.enrols(jsonb)', 'person'),
  ('person:device:revoke', 'person.revokes(jsonb)', 'person');

GRANT SELECT, INSERT, UPDATE ON person.device TO cella_app;
GRANT SELECT ON person.device TO cella_guards;
COMMENT ON COLUMN person.device.address IS 'not personal: the holder''s pseudonymous address';

-- A device's key is what checks a signature, so every reader reads the
-- keyring, signed in or not, as a session's device is checked before
-- anyone reads; beside core's row-level policy, which reads the rest.
CREATE POLICY keyring ON person.device FOR SELECT TO cella_app USING (true);
COMMENT ON POLICY keyring ON person.device IS 'shared: a device''s key checks a signature before anyone reads, so the keyring is every reader''s, its addresses pseudonymous';
