-- The project feat's analytical contract: each project with its circle,
-- days and budget, and its milestones.
CREATE VIEW project.projects AS
SELECT p.id, p.title, p.circle, p.started, p.due, cella.minor(p.budget) AS budget, p.archived, p.currency::text AS currency
FROM project.project p;
COMMENT ON VIEW project.projects IS 'audience: scoped by circle';
COMMENT ON COLUMN project.projects.budget IS 'money: currency';

CREATE VIEW project.milestones AS
SELECT m.project, m.n, m.title, m.due, m.completed, m.circle
FROM project.milestone m;
COMMENT ON VIEW project.milestones IS 'audience: scoped by circle';
