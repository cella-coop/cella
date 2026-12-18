-- Its WHENs are meeting-membership's rules, shared/models/rules.ts,
-- compiled by its driver, but the seat, sqlOnly.
-- The agenda's members are those who hold a seat that counts in its
-- circle on the verdict date (`circle_person.sits_in`): any person,
-- and in the assembly an active member, as membership says one is that
-- day, not by a copy of its status.
CREATE OR REPLACE FUNCTION meeting_membership.sits(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN m.id IS NULL THEN 'no meeting ' || coalesce(w.meeting::text, 'none') || '. Name a meeting the coop holds.'
    WHEN cella.actor() IS NULL THEN 'an agenda is drawn up by a member of its circle, and this write has no actor. Draw it up as a member.'
    WHEN NOT circle_person.sits_in(cella.actor(), m.circle, cella.verdict_date())
      THEN 'the actor holds no seat in ' || coalesce(m.circle::text, 'none') || ': its agenda is its members''. Ask a member seated in its circle.'
  END
  FROM (SELECT payload ->> 'meeting' AS meeting) w
  LEFT JOIN meeting.calendar m ON m.id = w.meeting;
END;
