-- motion:motion:propose — who decides what of seats: a seat is the
-- motion of a circle that may decide about its circle, never its own
-- but for the assembly's (`motion.decides`), and names a person whose
-- seat counts there (`circle_person.counts`), for a role of that circle:
-- an active member in the assembly, and elsewhere any person membership
-- has not suspended or let go; ending one names a seat held.
-- Which circle admits, suspends and lets members go is the collective
-- mandates', which the motion feat's guard `empowers` reads.
CREATE FUNCTION membership_motion.circle_asks(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT r FROM (
    SELECT CASE
      WHEN NOT EXISTS (SELECT FROM circle.circle c WHERE c.id = g.circle) THEN 'no circle ' || coalesce(g.circle, 'is named')
      WHEN g.kind = 'seat' AND NOT circle_person.counts(g.member, g.circle, cella.verdict_date())
        THEN 'the member may not sit in ' || g.circle || ': '
          || circle_person.unseated(g.member, g.circle, cella.verdict_date())
      WHEN g.kind = 'seat' AND g.role IS NOT NULL
        AND NOT EXISTS (SELECT FROM circle.role x WHERE x.id = g.role AND x.circle IN (g.circle, '*'))
        THEN 'no role ' || g.role || ' in ' || g.circle
      WHEN g.kind = 'unseat' AND NOT EXISTS (
        SELECT FROM circle.seat o
        WHERE o.id IS NOT NULL AND o.circle = g.circle AND o.member = g.member AND o.role IS NOT DISTINCT FROM g.role AND o.until IS NULL
      ) THEN 'the member holds no such seat in ' || g.circle
      WHEN NOT motion.decides(d.circle, g.circle)
        THEN d.circle || ' may not decide who sits in ' || g.circle
    END AS r
    FROM (
      SELECT m.motion, m.kind, m.args ->> 'circle' AS circle, m.args ->> 'member' AS member, m.args ->> 'role' AS role
      FROM motion.actions m
      WHERE m.motion = payload ->> 'motion' AND m.kind IN ('seat', 'unseat')
    ) g
    JOIN motion.docket d ON d.id = g.motion
  ) x
  WHERE r IS NOT NULL
  LIMIT 1;
END;

-- Each guard's WHENs are membership-motion's rules, shared/models/rules.ts,
-- compiled by its driver, but those it marks sqlOnly, and the guards it
-- lists sqlOnly whole; _tests/conformance.test.ts holds them equal. A
-- write citing a motion that has not carried is the motion feat's to
-- refuse, so each WHEN of such a guard holds only where it has.

-- membership:member:admit — an admission a close carries, an effect in
-- the close's transaction, makes the member it admits a member of the
-- root circle, with no role, whatever the motion's circle, as `seats`
-- judges a seat of its own. That the motion asks it, with its shares, is
-- `admits`; that the write admitted them, `membership.admitted`. An admission no passed close carries is
-- the motion feat's to refuse (`motion.carried`), so this one says nothing
-- of it, and that reason comes first.
CREATE FUNCTION membership_motion.closes(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN membership_motion.uncarried(payload ->> 'motion') <> TRUE AND (s.id IS NULL OR s.member IS DISTINCT FROM payload ->> 'member')
      THEN 'motion ' || coalesce((payload ->> 'motion')::text, 'none') || ' admits a member this write seats nowhere: an admission makes its member a member of the root circle. Seat the member the admission admits.'
    WHEN membership_motion.uncarried(payload ->> 'motion') <> TRUE AND membership_motion.seats(jsonb_build_object('seat', s.id, 'motion', payload ->> 'motion')) IS NOT NULL
      THEN 'the admission''s seat is not one the motion gives: ' || coalesce((membership_motion.seats(jsonb_build_object('seat', s.id, 'motion', payload ->> 'motion')))::text, 'none') || '. Seat the member as the motion gives.'
  END
  FROM (SELECT (payload ->> 'seat')::bigint AS seat) p
  LEFT JOIN circle.seat s ON s.id = p.seat;
END;

INSERT INTO cella.guard (op, fn, owner) VALUES
  ('motion:motion:propose', 'membership_motion.circle_asks(jsonb)', 'membership-motion'),
  ('membership:member:admit', 'membership_motion.closes(jsonb)', 'membership-motion');
