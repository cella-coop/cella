-- The queries the grafts joining meeting read it through, each a view
-- reading as its reader, under the tables' own row-level policies, so a
-- graft's read shows a meeting only to whoever reads it; a guard, run as
-- cella_guards, reads the whole through them (architecture/grafts.md,
-- "Permission propagation").

-- Each meeting, its circle, its time, where it meets and where it stands.
CREATE VIEW meeting.calendar WITH (security_invoker = true) AS
SELECT t.id, t.circle, t.title, t.at, t.place, t.link, t.scheduled, t.status, t.settled, t.minuted
FROM meeting.meeting t;

-- Each item of a meeting's agenda, in the order of `pos`.
CREATE VIEW meeting.agenda WITH (security_invoker = true) AS
SELECT t.circle, t.id, t.meeting, t.pos, t.title, t.presenter, t.minutes
FROM meeting.item t;

-- How each circle meets: its quorum, in percent, and whether its minutes
-- are adopted by motion.
CREATE VIEW meeting.settings WITH (security_invoker = true) AS
SELECT t.circle, t.quorum, t.adopts
FROM meeting.setting t;

GRANT SELECT ON meeting.calendar, meeting.agenda, meeting.settings TO cella_app, cella_guards;

-- A meeting as `meeting.calendar` shows it, its row read FOR SHARE as
-- its reader, for a write that must wait on a concurrent hold, as a mark
-- of attendance does: Postgres locks a row through a view only for a role
-- that may update the view.
CREATE FUNCTION meeting.pinned(id text) RETURNS SETOF meeting.calendar
LANGUAGE sql VOLATILE
BEGIN ATOMIC
  SELECT t.id, t.circle, t.title, t.at, t.place, t.link, t.scheduled, t.status, t.settled, t.minuted
  FROM meeting.meeting t WHERE t.id = pinned.id FOR SHARE;
END;

-- What the grafts joining meeting call, published as its queries
-- (architecture/package.md, "Queries in SQL").
COMMENT ON FUNCTION meeting.pinned(text) IS 'query: a meeting as meeting.calendar shows it, its row read FOR SHARE';
