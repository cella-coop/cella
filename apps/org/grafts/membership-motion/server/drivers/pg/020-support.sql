-- Support a motion grants and ends: a named outside person's hold on one
-- role in one circle until a day at most 30 days on, carried out by
-- core's circle-person:support:grant and :end, which cite the motion
-- under the collective mandate a seat is given by, `seat-member`. The
-- motion feat attaches its own `carried` to them as it registers them.
SELECT motion.register_cite('circle-person:support:grant', 'seat-member', 'membership-motion');
SELECT motion.register_cite('circle-person:support:end', 'seat-member', 'membership-motion');

-- What a motion may decide of support, registered with the motion feat
-- so its New form offers it: granting a person a role in a circle, for
-- an organisation, until a day; and ending it.
SELECT motion.register_carries('support', 'Grant support', '[{"name": "circle", "label": "Circle", "type": "text"}, {"name": "member", "label": "Address", "type": "text"}, {"name": "role", "label": "Role", "type": "text"}, {"name": "organisation", "label": "Support organisation", "type": "text"}, {"name": "until", "label": "Until (YYYY-MM-DD), at most 30 days on", "type": "text"}]', 'circle-person:support:grant', 'membership-motion');
SELECT motion.register_carries('end-support', 'End support', '[{"name": "circle", "label": "Circle", "type": "text"}, {"name": "member", "label": "Address", "type": "text"}, {"name": "role", "label": "Role", "type": "text"}]', 'circle-person:support:end', 'membership-motion');

-- Why support is not for an active member, who acts by their seats, or
-- null where the person is none.
CREATE FUNCTION membership_motion.member_supported(person text) RETURNS text
LANGUAGE sql STABLE
RETURN CASE WHEN EXISTS (SELECT FROM membership.roster m WHERE m.address = member_supported.person AND m.status = 'active')
  THEN 'the person named is an active member, who acts by their seats: support is for an outside person' END;

-- motion:motion:propose: each `support` and `end-support` is about a
-- circle the motion's circle may decide about (`motion.decides`); a
-- `support` is on sound terms on the motion's deadline, the first day it
-- could carry (`circle_person.support_flaw`), and names no active member;
-- an `end-support` names a support mandate that holds on the deadline
-- (`circle_person.support_unheld`). Each names the circle, the role and
-- the days, never the person.
CREATE FUNCTION membership_motion.support_asks(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT r FROM (
    SELECT coalesce(
      CASE WHEN NOT motion.decides(d.circle, m.args ->> 'circle')
        THEN 'a motion of ' || d.circle || ' does not decide about ' || coalesce(m.args ->> 'circle', 'no circle') || ': put it to a circle that may, or to the assembly' END,
      CASE WHEN m.kind = 'support' THEN coalesce(
        circle_person.support_flaw(m.args ->> 'circle', m.args ->> 'member', m.args ->> 'role', m.args ->> 'until', d.deadline),
        membership_motion.member_supported(m.args ->> 'member'))
      ELSE circle_person.support_unheld(m.args ->> 'circle', m.args ->> 'member', m.args ->> 'role', d.deadline) END) AS r
    FROM motion.actions m
    JOIN motion.docket d ON d.id = m.motion
    WHERE m.motion = payload ->> 'motion' AND m.kind IN ('support', 'end-support')
    ORDER BY m.n
  ) x
  WHERE r IS NOT NULL
  LIMIT 1;
END;

-- circle-person:support:grant: the cited motion carries a `support` of
-- the circle, person, role, organisation and day the write grants, and
-- the person is no active member. That the terms are sound on the verdict
-- date, and the mandate stands as the entry says, is core's
-- (`circle_person.supports`).
CREATE FUNCTION membership_motion.supports(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN membership_motion.uncarried(payload ->> 'motion') THEN NULL
    WHEN d.id IS NULL THEN 'no motion ' || coalesce(payload ->> 'motion', 'is cited')
    WHEN NOT EXISTS (
      SELECT FROM motion.actions m
      WHERE m.motion = d.id AND m.kind = 'support' AND m.args ->> 'circle' = payload ->> 'circle'
        AND m.args ->> 'member' = payload ->> 'person' AND m.args ->> 'role' = payload ->> 'role'
        AND btrim(m.args ->> 'organisation') = payload ->> 'organisation' AND btrim(m.args ->> 'until') = payload ->> 'until'
    ) THEN d.id || ' does not grant this support as ' || coalesce(payload ->> 'role', 'no role') || ' in ' || coalesce(payload ->> 'circle', 'no circle')
    ELSE membership_motion.member_supported(payload ->> 'person')
  END
  FROM (SELECT) x
  LEFT JOIN motion.docket d ON d.id = payload ->> 'motion';
END;

-- circle-person:support:end: the cited motion carries an `end-support` of
-- the circle, person and role the write ends.
CREATE FUNCTION membership_motion.ends_support(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN membership_motion.uncarried(payload ->> 'motion') THEN NULL
    WHEN d.id IS NULL THEN 'no motion ' || coalesce(payload ->> 'motion', 'is cited')
    WHEN NOT EXISTS (
      SELECT FROM motion.actions m
      WHERE m.motion = d.id AND m.kind = 'end-support' AND m.args ->> 'circle' = payload ->> 'circle'
        AND m.args ->> 'member' = payload ->> 'person' AND m.args ->> 'role' = payload ->> 'role'
    ) THEN d.id || ' does not end this support as ' || coalesce(payload ->> 'role', 'no role') || ' in ' || coalesce(payload ->> 'circle', 'no circle')
  END
  FROM (SELECT) x
  LEFT JOIN motion.docket d ON d.id = payload ->> 'motion';
END;

INSERT INTO cella.guard (op, fn, owner) VALUES
  ('motion:motion:propose', 'membership_motion.support_asks(jsonb)', 'membership-motion'),
  ('circle-person:support:grant', 'membership_motion.supports(jsonb)', 'membership-motion'),
  ('circle-person:support:end', 'membership_motion.ends_support(jsonb)', 'membership-motion');
