-- A device, by its public key, under one person's address for good: 32
-- bytes of Ed25519, or a P-256 point compressed in 33, its first byte 2
-- or 3, the algorithm hardware holds. Its line names its algorithm, as the write
-- that enrolled it named it, never read off the key's length, and a key
-- that is not its algorithm's is refused. A first device has no `enrolled_by`;
-- every later one names the device that signed its enrolment. A revoked
-- device stays, so what it signed before still reads back.
CREATE TABLE person.device (
  circle text NOT NULL,
  key bytea PRIMARY KEY,
  alg text NOT NULL CHECK (alg IN ('ed25519', 'p256')),
  address text NOT NULL,
  label text NOT NULL,
  enrolled date NOT NULL,
  enrolled_by bytea REFERENCES person.device,
  revoked date,
  CHECK (revoked IS NULL OR revoked >= enrolled),
  CONSTRAINT device_fits CHECK (CASE alg WHEN 'ed25519' THEN length(key) = 32 ELSE length(key) = 33 AND get_byte(key, 0) IN (2, 3) END)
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

-- A device is enrolled only in an algorithm the scope accepts on the
-- write's verdict date (`cella.accepting`), whichever write enrols it:
-- every enrolment reaches this table. A fold replays an enrolment the log
-- holds already, accepted on its own day, so it is never judged again.
CREATE FUNCTION person.accepted() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  why text := cella.accepting(NEW.alg);
BEGIN
  IF why IS NOT NULL AND current_setting('cella.folding', true) IS DISTINCT FROM 'on' THEN
    RAISE EXCEPTION 'device % is a % key, and %', left(encode(NEW.key, 'hex'), 16), NEW.alg, why
      USING ERRCODE = 'triggered_action_exception';
  END IF;
  RETURN NEW;
END
$$;

CREATE TRIGGER accepted BEFORE INSERT ON person.device
  FOR EACH ROW EXECUTE FUNCTION person.accepted();

-- The keyring: whether a device is a current key of the actor, enrolled
-- in the algorithm the write is signed on, so a signature is verified by the
-- algorithm its line names, in an algorithm the scope accepts on the
-- write's verdict date. The notary calls it for every write, before any
-- guard, under the log's head lock, so a revocation that settled first is
-- seen.
CREATE FUNCTION person.verifies(actor text, device bytea, alg text) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN d.key IS NULL THEN 'device ' || left(encode(x.device, 'hex'), 16) || ' is not enrolled'
    WHEN d.address <> x.actor THEN 'device ' || left(encode(x.device, 'hex'), 16) || ' signs for another person than the actor: sign with a device of the actor''s own'
    WHEN d.alg <> x.alg THEN 'device ' || left(encode(x.device, 'hex'), 16) || ' is enrolled as ' || d.alg || ', and the write is signed as ' || x.alg || ': sign it as ' || d.alg || ', as its line names'
    WHEN d.revoked IS NOT NULL THEN 'device ' || left(encode(x.device, 'hex'), 16) || ' was revoked on ' || to_char(d.revoked, 'YYYY-MM-DD') || ': sign with a current device'
    WHEN cella.accepting(d.alg) IS NOT NULL THEN 'device ' || left(encode(x.device, 'hex'), 16) || ' signs in ' || d.alg || ', and ' || cella.accepting(d.alg)
  END
  FROM (SELECT verifies.actor AS actor, verifies.device AS device, verifies.alg AS alg) x
  LEFT JOIN person.device d ON d.key = x.device;
END;

INSERT INTO cella.keyring (fn, owner) VALUES ('person.verifies(text, bytea, text)', 'person');

-- Each guard's WHENs are person's rules, shared/models/rules.ts,
-- compiled by its driver; _tests/conformance.test.ts holds them equal.

-- person:device:enrol — a person enrols a device for their own address,
-- signed by one of their current devices (the keyring has checked the
-- signer), and the device was enrolled by this write. Whose key it is is
-- identity, not a power, so this guard keeps it whatever mandate grants
-- keep-devices, over a circle or the whole org; the op registers whose
-- address the device is for too (circle-person's `008-own.sql`), which
-- core's guard on the power judges first.
CREATE FUNCTION person.enrols(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN p.address IS DISTINCT FROM cella.actor() THEN 'a person enrols a device for their own address alone. Sign in as the person the device is for.'
    WHEN d.key IS NULL THEN 'no device ' || coalesce(left(p.key, 16)::text, 'none') || ' is enrolled. Enrol the device the payload names.'
    WHEN d.address IS DISTINCT FROM p.address OR d.enrolled_by IS DISTINCT FROM cella.device() OR d.enrolled <> cella.verdict_date()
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
    WHEN d.key IS NULL THEN 'no device ' || coalesce(left(p.key, 16)::text, 'none') || ' is enrolled. Name a device the org holds.'
    WHEN d.address <> cella.actor() THEN 'device ' || coalesce(left(p.key, 16)::text, 'none') || ' is another person''s, and a person revokes only their own. Sign in as the person whose device it is.'
    WHEN d.revoked IS DISTINCT FROM cella.verdict_date() THEN 'device ' || coalesce(left(p.key, 16)::text, 'none') || ' was not revoked by this write. Revoke a device not yet revoked.'
  END
  FROM (SELECT payload ->> 'key' AS key) p
  LEFT JOIN person.device d ON encode(d.key, 'hex') = p.key;
END;

INSERT INTO cella.guard (op, fn, owner) VALUES
  ('person:device:enrol', 'person.enrols(jsonb)', 'person'),
  ('person:device:revoke', 'person.revokes(jsonb)', 'person');

-- A device is enrolled and revoked by these alone, which run as their
-- owner: the app role holds no insert, update or delete on the keyring,
-- so no write plants a device by a row of its own, and every enrolment,
-- a person's, a first device's and an agent's, calls `enrol_device`.
-- Each says whether it changed a row: a key enrolled already, a device
-- revoked already, changes none.
CREATE FUNCTION person.enrol_device(key bytea, alg text, address text, label text, enrolled date, enrolled_by bytea) RETURNS boolean
LANGUAGE sql SECURITY DEFINER SET search_path = pg_catalog, pg_temp
BEGIN ATOMIC
  WITH made AS (
    INSERT INTO person.device (key, alg, address, label, enrolled, enrolled_by)
    VALUES (enrol_device.key, enrol_device.alg, enrol_device.address, enrol_device.label, enrol_device.enrolled, enrol_device.enrolled_by)
    ON CONFLICT (key) DO NOTHING
    RETURNING 1
  )
  SELECT EXISTS (SELECT FROM made);
END;
COMMENT ON FUNCTION person.enrol_device(bytea, text, text, text, date, bytea) IS 'audience: the app''s writes: enrols one device, under the write''s own verdict, and returns only whether it did';
REVOKE EXECUTE ON FUNCTION person.enrol_device(bytea, text, text, text, date, bytea) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION person.enrol_device(bytea, text, text, text, date, bytea) TO cella_app;

CREATE FUNCTION person.revoke_device(key bytea, revoked date) RETURNS boolean
LANGUAGE sql SECURITY DEFINER SET search_path = pg_catalog, pg_temp
BEGIN ATOMIC
  WITH gone AS (
    UPDATE person.device d SET revoked = revoke_device.revoked
    WHERE d.key = revoke_device.key AND d.revoked IS NULL
    RETURNING 1
  )
  SELECT EXISTS (SELECT FROM gone);
END;
COMMENT ON FUNCTION person.revoke_device(bytea, date) IS 'audience: the app''s writes: revokes one device, under the write''s own verdict, and returns only whether it did';
REVOKE EXECUTE ON FUNCTION person.revoke_device(bytea, date) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION person.revoke_device(bytea, date) TO cella_app;

GRANT SELECT ON person.device TO cella_app;
GRANT SELECT ON person.device TO cella_guards;
COMMENT ON COLUMN person.device.address IS 'not personal: the holder''s pseudonymous address';

-- A device's key is what checks a signature, so every reader reads the
-- keyring, signed in or not, as a session's device is checked before
-- anyone reads; beside core's row-level policy, which reads the rest.
CREATE POLICY keyring ON person.device FOR SELECT TO cella_app USING (true);
COMMENT ON POLICY keyring ON person.device IS 'shared: a device''s key checks a signature before anyone reads, so the keyring is every reader''s, its addresses pseudonymous';
