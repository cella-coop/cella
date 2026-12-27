-- Who is expected at a meeting: the members seated in its circle on its
-- day whose seat counts then (`circle_person.counted`, so a member who has
-- left, been excluded or is suspended is on no roll), each with their
-- mark if they have one, and the members marked who are not, who came as
-- guests. Its marks read through core's `circle.linked`, each at a
-- meeting its reader reads, so a guest they cannot read is a Restricted
-- row, its member null, its mark its own, and a seated member's mark
-- reads to a reader of the meeting whether or not they read the member.
CREATE VIEW meeting_membership.roll WITH (security_invoker = true) AS
SELECT m.id AS meeting, s.member, true AS seated, a.status
FROM meeting.calendar m
CROSS JOIN LATERAL circle.seated(m.circle, m.at::date) AS s(member)
LEFT JOIN circle.linked(NULL::meeting_membership.attendance) a ON a.meeting = m.id AND a.member = s.member
WHERE circle_person.counted(s.member, m.circle, m.at::date)
UNION ALL
SELECT a.meeting, r.address, false, a.status
FROM circle.linked(NULL::meeting_membership.attendance) a
JOIN meeting.calendar m ON m.id = a.meeting
LEFT JOIN membership.roster r ON r.address = a.member
WHERE NOT (EXISTS (SELECT FROM circle.seated(m.circle, m.at::date) s WHERE s = a.member)
  AND circle_person.counted(a.member, m.circle, m.at::date));

-- Whether a meeting is quorate: its seats, the seated members present,
-- and how many must be, the circle's share of its seats rounded up.
-- Guests count for nothing.
CREATE VIEW meeting_membership.quorum WITH (security_invoker = true) AS
SELECT m.id AS meeting,
       count(r.member) FILTER (WHERE r.seated)::integer AS seats,
       count(r.member) FILTER (WHERE r.seated AND r.status = 'present')::integer AS present,
       ceil(count(r.member) FILTER (WHERE r.seated) * coalesce(s.quorum, 50) / 100.0)::integer AS needed
FROM meeting.calendar m
LEFT JOIN meeting_membership.roll r ON r.meeting = m.id
LEFT JOIN meeting.settings s ON s.circle = m.circle
GROUP BY m.id, s.quorum;

-- Each guard's WHENs are meeting-membership's rules,
-- shared/models/rules.ts, compiled by its driver, but those it marks
-- sqlOnly; _tests/conformance.test.ts holds them equal.

-- meeting:item:add, :move, :remove — the actor is an active member
-- seated in the meeting's circle on the verdict date: `discuss`, granted
-- to the members of every circle in Lanterne, which circle_person.may
-- finds on any seat, is held in
-- the meeting's circle.
CREATE FUNCTION meeting_membership.sits(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN m.id IS NULL THEN 'no meeting ' || coalesce(w.meeting::text, 'none') || '. Name a meeting the coop holds.'
    WHEN cella.actor() IS NULL THEN 'an agenda is drawn up by a member of its circle, and this write has no actor. Draw it up as a member.'
    WHEN NOT EXISTS (SELECT FROM circle.seated(m.circle, cella.verdict_date()) s WHERE s = cella.actor())
      OR NOT EXISTS (SELECT FROM membership.roster mm WHERE mm.address = cella.actor() AND mm.status = 'active')
      THEN 'the actor holds no seat in ' || coalesce(m.circle::text, 'none') || ': its agenda is its members''. Ask a member seated in its circle.'
  END
  FROM (SELECT payload ->> 'meeting' AS meeting) w
  LEFT JOIN meeting.calendar m ON m.id = w.meeting;
END;

-- meeting-membership:attendance:record — the minutes' keeper records only
-- those expected, the members seated in the meeting's circle on its day
-- whose seat counts then; anyone else marks themselves, as a guest.
CREATE FUNCTION meeting_membership.records(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN m.id IS NULL THEN 'no meeting ' || coalesce(w.meeting::text, 'none') || '. Name a meeting the coop holds.'
    WHEN NOT circle_person.sits_in(w.member, m.circle, m.at::date)
      THEN 'the member holds no seat in ' || coalesce(m.circle::text, 'none') || ' on ' || coalesce((m.at::date)::text, 'none') || '. Let them mark themselves, as a guest.'
  END
  FROM (SELECT payload ->> 'meeting' AS meeting, payload ->> 'member' AS member) w
  LEFT JOIN meeting.calendar m ON m.id = w.meeting;
END;

INSERT INTO cella.guard (op, fn, owner) VALUES
  ('meeting:item:add', 'meeting_membership.sits(jsonb)', 'meeting-membership'),
  ('meeting:item:move', 'meeting_membership.sits(jsonb)', 'meeting-membership'),
  ('meeting:item:remove', 'meeting_membership.sits(jsonb)', 'meeting-membership'),
  ('meeting-membership:attendance:record', 'meeting_membership.records(jsonb)', 'meeting-membership');

GRANT USAGE ON SCHEMA meeting_membership TO cella_app, cella_guards;
GRANT SELECT ON meeting_membership.roll, meeting_membership.quorum TO cella_app, cella_guards;

-- Its record's own feat is an end too (architecture/grafts.md, "Permission
-- propagation"): the meeting's circle, read from the meeting by the id the payload's `meeting`
-- names through meeting's published query, `meeting.calendar`, never its table, null
-- where there is none, so circle-person's guard judges keep-minutes over the
-- circle the meeting is in, and not only over the one the payload names.
CREATE FUNCTION meeting_membership.owning(id text) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT r.circle FROM meeting.calendar r WHERE r.id = owning.id;
END;

SELECT circle_person.register_binding('meeting-membership:attendance:record', 'meeting', 'meeting_membership.owning(text)', 'keep-minutes', 'meeting-membership');
