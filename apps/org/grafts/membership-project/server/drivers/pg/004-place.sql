-- Who runs a project day to day, its lead and its members, independent
-- of who wrote its log: at most one lead, as many members as join it,
-- both active members as membership-task's assignee is one. The last
-- placing written replaces the whole of it. Links, no records of their own:
-- they keep no circle and read where their project and their member both
-- read, by core's policy ends.
CREATE TABLE membership_project.lead (
  project text PRIMARY KEY,
  member text NOT NULL
);
COMMENT ON TABLE membership_project.lead IS 'link: project = project.project.id, member = membership.member.address';

CREATE TABLE membership_project.member (
  project text NOT NULL,
  member text NOT NULL,
  PRIMARY KEY (project, member)
);
COMMENT ON TABLE membership_project.member IS 'link: project = project.project.id, member = membership.member.address';

CREATE INDEX ON membership_project.member (member);

-- Both sides resolve: the project exists and is live, as a share's is, and
-- the member is active, as membership-task's assignee is.
CREATE FUNCTION membership_project.placed() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  archived date;
BEGIN
  SELECT p.archived INTO archived FROM project.portfolio p WHERE p.id = NEW.project;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'no project %', NEW.project USING ERRCODE = 'triggered_action_exception';
  END IF;
  IF archived IS NOT NULL THEN
    RAISE EXCEPTION '% was archived on %', NEW.project, archived USING ERRCODE = 'triggered_action_exception';
  END IF;
  IF NOT membership.active(NEW.member, cella.verdict_date()) THEN
    RAISE EXCEPTION 'a project member named is no active member: a project''s members are active members' USING ERRCODE = 'triggered_action_exception';
  END IF;
  RETURN NEW;
END
$$;

CREATE TRIGGER placed BEFORE INSERT OR UPDATE ON membership_project.lead
  FOR EACH ROW EXECUTE FUNCTION membership_project.placed();

CREATE TRIGGER placed BEFORE INSERT OR UPDATE ON membership_project.member
  FOR EACH ROW EXECUTE FUNCTION membership_project.placed();

GRANT SELECT, INSERT, UPDATE, DELETE ON membership_project.lead, membership_project.member TO cella_app;
GRANT SELECT ON membership_project.lead, membership_project.member TO cella_guards;

-- Its WHENs are membership-project's rules, shared/models/rules.ts,
-- compiled by its driver; _tests/conformance.test.ts holds them
-- equal.

-- membership-project:project:place — the project it names exists and is
-- live. The trigger refuses a missing or archived project where a row is
-- written; this refuses one, in its words, where none is, a placing of no
-- lead and no members.
CREATE FUNCTION membership_project.places(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN p.id IS NULL THEN 'no project ' || coalesce(w.project, 'is named')
    WHEN p.archived IS NOT NULL THEN p.id || ' was archived on ' || p.archived
  END
  FROM (SELECT payload ->> 'project' AS project) w
  LEFT JOIN project.portfolio p ON p.id = w.project;
END;

INSERT INTO cella.guard (op, fn, owner) VALUES
  ('membership-project:project:place', 'membership_project.places(jsonb)', 'membership-project');
