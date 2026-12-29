CREATE SCHEMA project_task;

-- Which project a task is in, and which of its milestones, if any. A task
-- with no row here stands alone, which is not invalid; it is in one
-- project at a time, and the last filing wins.
-- A link, no record of its own: it keeps no circle and reads where
-- its task and its project both read, by core's policy ends.
CREATE TABLE project_task.filing (
  task text PRIMARY KEY,
  project text NOT NULL,
  milestone integer
);
COMMENT ON TABLE project_task.filing IS 'link: task = task.task.id, project = project.project.id';

CREATE INDEX ON project_task.filing (project);

-- Both sides resolve: the task exists, its project exists and is not
-- archived, and its milestone is one of the project's.
CREATE FUNCTION project_task.resolves() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  archived date;
BEGIN
  IF NOT EXISTS (SELECT FROM task.worklist t WHERE t.id = NEW.task) THEN
    RAISE EXCEPTION 'no task %', NEW.task USING ERRCODE = 'triggered_action_exception';
  END IF;
  SELECT p.archived INTO archived FROM project.portfolio p WHERE p.id = NEW.project;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'no project %', NEW.project USING ERRCODE = 'triggered_action_exception';
  END IF;
  IF archived IS NOT NULL THEN
    RAISE EXCEPTION '% was archived on %: it takes no tasks', NEW.project, archived USING ERRCODE = 'triggered_action_exception';
  END IF;
  IF NEW.milestone IS NOT NULL AND NOT EXISTS (
    SELECT FROM project.phases m WHERE m.project = NEW.project AND m.n = NEW.milestone
  ) THEN
    RAISE EXCEPTION '% has no milestone %', NEW.project, NEW.milestone USING ERRCODE = 'triggered_action_exception';
  END IF;
  RETURN NEW;
END
$$;

CREATE TRIGGER resolves BEFORE INSERT OR UPDATE ON project_task.filing
  FOR EACH ROW EXECUTE FUNCTION project_task.resolves();

-- Each project's tasks: how many, and how many are done, counting what
-- `tasks` lists (architecture/grafts.md, "Permission propagation"): each filing
-- of a project its reader reads, read through core's `circle.linked`, so
-- a task its reader cannot read is one of its tasks, and never one done.
CREATE VIEW project_task.count WITH (security_invoker = true) AS
SELECT f.project, count(*)::integer AS tasks, (count(*) FILTER (WHERE t.status = 'done'))::integer AS done
FROM circle.linked(NULL::project_task.filing) f
JOIN project.portfolio p ON p.id = f.project
LEFT JOIN task.worklist t ON t.id = f.task
GROUP BY f.project;

-- A query (architecture/package.md, "Queries in SQL"): each filed task of a
-- project its reader reads, with its project, its milestone's title and
-- `n`, its place in its project's list, open ones first, then by
-- priority, due day and id. It reads as its reader, the filings through
-- core's `circle.linked`, a filing either of whose ends they read, so a
-- task whose circle they do not read, which `task.worklist` shows them
-- no row of, is a Restricted row: its id, title, status, priority and due
-- day null, its milestone the filing's own, after the tasks they read.
CREATE VIEW project_task.tasks WITH (security_invoker = true) AS
SELECT f.project, t.id, t.title, t.status, t.priority, to_char(t.due, 'YYYY-MM-DD') AS due, m.title AS phase,
  (row_number() OVER (
    PARTITION BY f.project
    ORDER BY t.id IS NULL, t.status = 'done', array_position(ARRAY['urgent', 'high', 'normal', 'low'], t.priority), t.due NULLS LAST, t.id
  ))::integer AS n
FROM circle.linked(NULL::project_task.filing) f
JOIN project.portfolio p ON p.id = f.project
LEFT JOIN task.worklist t ON t.id = f.task
LEFT JOIN project.phases m ON m.project = f.project AND m.n = f.milestone;

COMMENT ON VIEW project_task.tasks IS 'query: a project''s tasks, open ones first';

GRANT USAGE ON SCHEMA project_task TO cella_app, cella_guards;
GRANT SELECT ON project_task.filing, project_task.count TO cella_app, cella_guards;
GRANT SELECT ON project_task.tasks TO cella_app;
GRANT INSERT, UPDATE ON project_task.filing TO cella_app;
