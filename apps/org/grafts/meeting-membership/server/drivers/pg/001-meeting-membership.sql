CREATE SCHEMA meeting_membership;

-- Who came to a meeting: each member marked present, excused or absent,
-- the last mark winning, with the day it was made and who made it. A
-- member with no row was not marked. Who was expected, the circle's
-- seats, is meeting-membership's. A link, no record of its own: it keeps
-- no circle and reads where its meeting and its member both read, by
-- core's policy ends.
CREATE TABLE meeting_membership.attendance (
  meeting text NOT NULL,
  member text NOT NULL,
  status text NOT NULL CHECK (status IN ('present', 'excused', 'absent')),
  marked date,
  by text,
  PRIMARY KEY (meeting, member)
);
COMMENT ON TABLE meeting_membership.attendance IS 'link: meeting = meeting.meeting.id, member = membership.member.address';

CREATE INDEX ON meeting_membership.attendance (member);

-- Both sides resolve: the meeting exists and is still scheduled, since
-- holding it fixes who came, and the member is an active one. The
-- meeting is read by `meeting.pinned`, its row FOR SHARE, as its agenda's
-- trigger reads it, so a mark and a concurrent hold are serialised.
CREATE FUNCTION meeting_membership.resolves() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  m meeting.calendar;
BEGIN
  SELECT * INTO m FROM meeting.pinned(NEW.meeting);
  IF NOT FOUND THEN
    RAISE EXCEPTION 'no meeting %', NEW.meeting USING ERRCODE = 'triggered_action_exception';
  END IF;
  IF m.status <> 'scheduled' THEN
    RAISE EXCEPTION '% was % on %: who came is fixed', m.id, m.status, m.settled
      USING ERRCODE = 'triggered_action_exception';
  END IF;
  IF NOT EXISTS (SELECT FROM membership.roster mm WHERE mm.address = NEW.member AND mm.status = 'active') THEN
    RAISE EXCEPTION 'the attendee is no active member: only a member attends'
      USING ERRCODE = 'triggered_action_exception';
  END IF;
  RETURN NEW;
END
$$;

CREATE TRIGGER resolves BEFORE INSERT OR UPDATE ON meeting_membership.attendance
  FOR EACH ROW EXECUTE FUNCTION meeting_membership.resolves();

-- Each guard's WHENs are meeting-membership's rules,
-- shared/models/rules.ts, compiled by its driver, but those it marks
-- sqlOnly; _tests/conformance.test.ts holds them equal.

-- meeting-membership:attendance:mark — a member marks their own attendance,
-- and no one else's.
CREATE FUNCTION meeting_membership.marks(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN w.member IS DISTINCT FROM cella.actor()
      THEN 'a member marks their own attendance alone. Mark yourself, or ask the minutes'' keeper to record another.'
  END
  FROM (SELECT payload ->> 'member' AS member) w;
END;

INSERT INTO cella.guard (op, fn, owner) VALUES ('meeting-membership:attendance:mark', 'meeting_membership.marks(jsonb)', 'meeting-membership');

-- Recording another member's attendance is the minutes' keeper's; that
-- it reaches the meeting's circle, and that the member was expected
-- there, are meeting-membership's guards on the op.
-- Marking one's own attendance is every member's right, `mark-attendance`.
INSERT INTO cella.power (op, power, amount, owner) VALUES
  ('meeting-membership:attendance:record', 'keep-minutes', NULL, 'meeting-membership'),
  ('meeting-membership:attendance:mark', 'mark-attendance', NULL, 'meeting-membership');

-- A mark is this graft's own record, in the circle of the meeting it is
-- at, judged there by mark-attendance or keep-minutes, and binds nothing
-- past it but its member, which is no end, as a person is: neither op
-- registers an end (architecture/grafts.md, "Permission propagation").
SELECT circle_person.register_unbound('meeting-membership:attendance:mark', 'member', 'meeting-membership');
SELECT circle_person.register_unbound('meeting-membership:attendance:record', 'member', 'meeting-membership');

GRANT USAGE ON SCHEMA meeting_membership TO cella_app, cella_guards;
GRANT SELECT, INSERT, UPDATE ON meeting_membership.attendance TO cella_app;
GRANT SELECT ON meeting_membership.attendance TO cella_guards;
