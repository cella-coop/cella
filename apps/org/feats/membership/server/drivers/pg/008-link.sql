-- An invitation is taken up by a one-time link: the invitee opens it, their
-- browser makes their first device and signs its own acceptance, and the
-- acceptance enrols the device. Each link is the SHA-256 of a secret the
-- inviter's browser drew, which only the link holds: the server keeps the
-- digest, never the secret. An invited member may hold several links,
-- since a link is a fact and two do no harm; the first taken up ends them
-- all.
CREATE TABLE membership.link (
  circle text NOT NULL DEFAULT circle.assembly() REFERENCES circle.circle,
  digest bytea PRIMARY KEY CHECK (length(digest) = 32),
  member text NOT NULL REFERENCES membership.member (address),
  made date NOT NULL
);

-- From here on an invitation's row is its acceptance: the first device it
-- enrolled, the label the invitee gave it and the day.
ALTER TABLE membership.invitation ADD COLUMN accepted date;

-- Each guard's WHENs are membership's rules, shared/models/rules.ts,
-- compiled by its driver; _tests/conformance.test.ts holds them
-- equal.

-- membership:member:invite — the link its payload names, if any, is the
-- member's, made by this write.
CREATE OR REPLACE FUNCTION membership.carries(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN p.link IS NOT NULL AND l.member IS DISTINCT FROM p.member
      THEN 'the invitation carries no link its payload names. Name the link made for the member.'
    WHEN p.link IS NOT NULL AND l.made IS DISTINCT FROM cella.verdict_date() THEN 'the link was not made by the write. Make the link as you invite.'
  END
  FROM (SELECT payload ->> 'member' AS member, payload ->> 'link' AS link) p
  LEFT JOIN membership.link l ON encode(l.digest, 'hex') = p.link;
END;

-- membership:member:link — a new link for someone invited who has not
-- taken up their invitation, made by this write.
CREATE FUNCTION membership.links(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN m.address IS NULL THEN 'no such member. Name a member the org holds.'
    WHEN m.status <> 'invited' THEN 'the member is ' || coalesce(m.status::text, 'none') || ', and a link is for someone invited. Invite them first.'
    WHEN i.member IS NOT NULL THEN 'the member has taken up their invitation. They need no new link.'
    WHEN l.member IS DISTINCT FROM p.member OR l.made IS DISTINCT FROM cella.verdict_date()
      THEN 'the write did not make the link. Make a new link for the member.'
  END
  FROM (SELECT payload ->> 'member' AS member, payload ->> 'link' AS link) p
  LEFT JOIN membership.member m ON m.address = p.member
  LEFT JOIN membership.invitation i ON i.member = p.member
  LEFT JOIN membership.link l ON encode(l.digest, 'hex') = p.link;
END;

-- membership:member:accept — the invitee took up their invitation by one
-- of its links, signed by the device this write enrolled as their first:
-- enrolled by no device, on the verdict date, the key the payload names.
CREATE FUNCTION membership.accepts(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN cella.actor() IS DISTINCT FROM p.member THEN 'an invitation is taken up by whom it invites. Sign in as the invitee.'
    WHEN m.status IS DISTINCT FROM 'invited' THEN 'the member named is not invited. Take up an invitation still open.'
    WHEN l.member IS DISTINCT FROM p.member
      THEN 'the link is not the invitee''s. Open a link the invitation made.'
    WHEN i.accepted IS DISTINCT FROM cella.verdict_date() OR encode(i.key, 'hex') IS DISTINCT FROM p.key
      THEN 'the write did not take up the invitation. Take it up with the key the payload names.'
    WHEN encode(cella.device(), 'hex') IS DISTINCT FROM p.key THEN 'an invitation is taken up by the device it enrols. Sign with the new device.'
    WHEN d.address IS DISTINCT FROM p.member OR d.enrolled_by IS NOT NULL OR d.enrolled IS DISTINCT FROM cella.verdict_date()
      THEN 'the write did not enrol the device. Enrol the invitee''s first device as you take it up.'
  END
  FROM (SELECT payload ->> 'member' AS member, payload ->> 'link' AS link, payload ->> 'key' AS key) p
  LEFT JOIN membership.member m ON m.address = p.member
  LEFT JOIN membership.link l ON encode(l.digest, 'hex') = p.link
  LEFT JOIN membership.invitation i ON i.member = p.member
  LEFT JOIN person.device d ON d.key = i.key;
END;

INSERT INTO cella.guard (op, fn, owner) VALUES
  ('membership:member:link', 'membership.links(jsonb)', 'membership'),
  ('membership:member:accept', 'membership.accepts(jsonb)', 'membership');

-- A new link needs the power its invitation did. Taking up an invitation
-- needs no power: its authority is the link its invitation made, under
-- invite-member, and membership.accepts judges it whole, the invitee the
-- link names, an invitation still open and their first device.
INSERT INTO cella.power (op, power, amount, owner) VALUES
  ('membership:member:link', 'invite-member', NULL, 'membership');

-- The acceptance is signed by the first device it enrols, which the
-- keyring does not hold as it begins: the notary opens it reading as its
-- reader, and asks the keyring at submit, after its state.
SELECT cella.lets_enrol('membership:member:accept');

-- An admission no longer enrols a device: the acceptance did. It is
-- refused for someone who holds no current device, invited or a worker,
-- so no member is admitted unable to sign.
DROP TRIGGER enrol ON membership.member;
DROP FUNCTION membership.enrol();

CREATE FUNCTION membership.signs() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NOT EXISTS (SELECT FROM person.device d WHERE d.address = NEW.address AND d.revoked IS NULL) THEN
    RAISE EXCEPTION 'the member holds no device to sign with: they take up their invitation first'
      USING ERRCODE = 'triggered_action_exception';
  END IF;
  RETURN NULL;
END
$$;

CREATE TRIGGER signs AFTER UPDATE OF status ON membership.member
  FOR EACH ROW WHEN (OLD.status = 'invited' AND NEW.status = 'active')
  EXECUTE FUNCTION membership.signs();

GRANT SELECT, INSERT ON membership.link TO cella_app;
GRANT SELECT ON membership.link TO cella_guards;

-- Whom a link invites, while they have not taken it up: read by the
-- link's secret, the one key to it, before anyone is signed in, so it
-- reads past the row-level policies as its owner and answers only for
-- the secret it is given.
CREATE FUNCTION membership.invited(secret bytea) RETURNS TABLE (member text, name text)
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
BEGIN ATOMIC
  SELECT m.address, p.name
  FROM membership.link l
  JOIN membership.member m ON m.address = l.member AND m.status = 'invited'
  JOIN person.person p ON p.address = m.address
  WHERE l.digest = sha256(invited.secret)
    AND NOT EXISTS (SELECT FROM membership.invitation i WHERE i.member = m.address);
END;
COMMENT ON FUNCTION membership.invited(bytea) IS 'audience: keyed by secret: whom a link invites, for whoever holds its secret';
REVOKE EXECUTE ON FUNCTION membership.invited(bytea) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION membership.invited(bytea) TO cella_app;
