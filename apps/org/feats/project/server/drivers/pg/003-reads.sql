-- Who reads projects beside core's row-level policy, which reads them by
-- `read`: whoever holds a power over them, in the circles its mandate
-- covers, since what a mandate acts on its holder reads. charge-project,
-- which no command of the project's own needs, is the power a graft's op
-- asks over the project it files a record onto; a mandate of it scoped
-- held covers no circle's records, so it opens no rows.
INSERT INTO cella.reading (what, key, power, owner) VALUES
  ('project', NULL, 'manage-project', 'project'),
  ('project', NULL, 'set-budget', 'project'),
  ('project', NULL, 'charge-project', 'project');
