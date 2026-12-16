-- The project-task graft's analytical contract: which project, and which
-- of its milestones, each task is filed under, and each end's circle,
-- the task's and the project's.
CREATE VIEW project_task.filings AS
SELECT f.task, f.project, f.milestone, t.circle, p.circle AS project_circle
FROM project_task.filing f
JOIN task.tasks t ON t.id = f.task
JOIN project.projects p ON p.id = f.project;
COMMENT ON VIEW project_task.filings IS 'audience: scoped by circle';
