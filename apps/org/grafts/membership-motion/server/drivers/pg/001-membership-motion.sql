CREATE SCHEMA membership_motion;

-- What a motion may decide of a member, registered with the motion
-- feat so its New form offers them: admitting someone invited, with the
-- shares they subscribe; suspending a member; reinstating a suspended
-- member; excluding a member.
SELECT motion.register_carries('admit', 'Admit a member', '[{"name": "member", "label": "Address", "type": "text"}, {"name": "shares", "label": "Shares", "type": "number"}]', 'membership:member:admit', 'membership-motion');
SELECT motion.register_carries('suspend', 'Suspend a member', '[{"name": "member", "label": "Address", "type": "text"}]', 'membership:member:suspend', 'membership-motion');
SELECT motion.register_carries('reinstate', 'Reinstate a member', '[{"name": "member", "label": "Address", "type": "text"}]', 'membership:member:reinstate', 'membership-motion');
SELECT motion.register_carries('exclude', 'Exclude a member', '[{"name": "member", "label": "Address", "type": "text"}]', 'membership:member:exclude', 'membership-motion');

-- The actions of those kinds, each with the member it names and, for an
-- admission, the shares as a whole number or none. The motion is named
-- by id and the member by address, with no foreign key into either feat;
-- the guards resolve them.
CREATE VIEW membership_motion.action WITH (security_invoker = true) AS
SELECT m.motion, m.n, m.kind, m.args ->> 'member' AS member,
       CASE WHEN m.args ->> 'shares' ~ '^[0-9]{1,9}$' THEN (m.args ->> 'shares')::integer END AS shares
FROM motion.actions m
WHERE m.kind IN ('admit', 'suspend', 'reinstate', 'exclude');

-- Whether a cited motion has not yet carried what it asks: it is no
-- motion, or it has not closed and passed. That is the motion feat's to
-- refuse (`motion.carried`), so a guard of this graft on a cited write
-- says nothing of such a motion, and that reason comes first.
CREATE FUNCTION membership_motion.uncarried(ref text) RETURNS boolean
LANGUAGE sql STABLE
RETURN NOT coalesce((SELECT d.closed IS NOT NULL AND motion.passes(d.id) FROM motion.docket d WHERE d.id = ref), false);

-- Each guard's WHENs are membership-motion's rules, shared/models/rules.ts,
-- compiled by its driver, but those it marks sqlOnly, and the guards it
-- lists sqlOnly whole; _tests/conformance.test.ts holds them equal. A
-- write citing a motion that has not carried is the motion feat's to
-- refuse, so each WHEN of such a guard holds only where it has.

-- motion:motion:propose — each action of this graft's kinds names a
-- member it can apply to: someone invited, with shares, to admit; an
-- active member to suspend; a suspended one to reinstate; an active or
-- suspended one to exclude.
CREATE FUNCTION membership_motion.asks(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT r FROM (
    SELECT CASE
      WHEN m.member IS NULL THEN m.motion || ' names no member to ' || m.kind
      WHEN mm.address IS NULL THEN m.motion || ' names someone who is no member: name a member to ' || m.kind
      WHEN m.kind = 'admit' AND mm.status <> 'invited' THEN 'the member is ' || mm.status || ', not invited'
      WHEN m.kind = 'admit' AND coalesce(m.shares, 0) <= 0 THEN 'an admission subscribes a whole number of shares'
      WHEN m.kind = 'suspend' AND mm.status <> 'active' THEN 'the member is ' || mm.status || ', not active'
      WHEN m.kind = 'reinstate' AND mm.status <> 'suspended' THEN 'the member is ' || mm.status || ', not suspended'
      WHEN m.kind = 'exclude' AND mm.status NOT IN ('active', 'suspended') THEN 'the member is ' || mm.status || ', not active or suspended'
    END AS r
    FROM membership_motion.action m
    LEFT JOIN membership.roster mm ON mm.address = m.member
    WHERE m.motion = payload ->> 'motion'
  ) x
  WHERE r IS NOT NULL
  LIMIT 1;
END;

-- membership:member:admit — the cited motion asks to admit this member,
-- with these shares. That it closed and passed on its roll is the
-- motion feat's guard, `motion.carried`: an admission cites a motion.
CREATE FUNCTION membership_motion.admits(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN d.id IS NULL THEN 'no motion ' || coalesce(p.motion::text, 'none') || '. Cite the motion that carries the write.'
    WHEN NOT EXISTS (
      SELECT FROM membership_motion.action m
      WHERE m.motion = d.id AND m.kind = 'admit' AND m.member = p.member AND m.shares = p.shares
    ) THEN 'motion ' || coalesce(d.id::text, 'none') || ' does not admit the member with ' || coalesce(p.shares::text, 'none') || ' shares. Cite the motion that admits them.'
  END
  FROM (SELECT payload ->> 'motion' AS motion, payload ->> 'member' AS member, (payload ->> 'shares')::integer AS shares) p
  LEFT JOIN motion.docket d ON d.id = p.motion;
END;

-- membership:member:suspend, membership:member:reinstate,
-- membership:member:exclude — the cited motion asks
-- this of this member.
CREATE FUNCTION membership_motion.ends(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN membership_motion.uncarried(payload ->> 'motion') <> TRUE AND d.id IS NULL THEN 'no motion ' || coalesce(p.motion::text, 'none') || '. Cite the motion that carries the write.'
    WHEN membership_motion.uncarried(payload ->> 'motion') <> TRUE AND NOT EXISTS (
      SELECT FROM membership_motion.action m
      WHERE m.motion = d.id AND m.kind = split_part(cella.action(), ':', 3) AND m.member = p.member
    ) THEN 'motion ' || coalesce(d.id::text, 'none') || ' does not ' || coalesce((split_part(cella.action(), ':', 3))::text, 'none') || ' the member. Cite the motion that asks it.'
  END
  FROM (SELECT payload ->> 'motion' AS motion, payload ->> 'member' AS member) p
  LEFT JOIN motion.docket d ON d.id = p.motion;
END;

INSERT INTO cella.guard (op, fn, owner) VALUES
  ('motion:motion:propose', 'membership_motion.asks(jsonb)', 'membership-motion'),
  ('membership:member:admit', 'membership_motion.admits(jsonb)', 'membership-motion'),
  ('membership:member:suspend', 'membership_motion.ends(jsonb)', 'membership-motion'),
  ('membership:member:reinstate', 'membership_motion.ends(jsonb)', 'membership-motion'),
  ('membership:member:exclude', 'membership_motion.ends(jsonb)', 'membership-motion');
SELECT motion.register_cite('membership:member:admit', 'admit-member', 'membership-motion');
SELECT motion.register_cite('membership:member:suspend', 'suspend-member', 'membership-motion');
SELECT motion.register_cite('membership:member:reinstate', 'suspend-member', 'membership-motion');
SELECT motion.register_cite('membership:member:exclude', 'exclude-member', 'membership-motion');

GRANT USAGE ON SCHEMA membership_motion TO cella_app, cella_guards;
GRANT SELECT ON membership_motion.action TO cella_app, cella_guards;
