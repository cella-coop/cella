-- The power each proposal write needs, in the proposal's circle: `discuss`,
-- the participant's, which every seat in a circle holds there, so whoever
-- sits in a circle drafts its proposals and discusses them; that a write
-- but a draft and a comment is an author's is the feat's own guard. Its
-- adoption needs the adopting circle's motion instead, which
-- motion-proposal registers in `motion.cites`.
INSERT INTO cella.power (op, power, amount, owner) VALUES
  ('proposal:proposal:draft', 'discuss', NULL, 'proposal'),
  ('proposal:proposal:revise', 'discuss', NULL, 'proposal'),
  ('proposal:proposal:publish', 'discuss', NULL, 'proposal'),
  ('proposal:proposal:withdraw', 'discuss', NULL, 'proposal'),
  ('proposal:author:add', 'discuss', NULL, 'proposal');

-- A proposal's title may name a person, in its authors' words: personal
-- data of class `profile`, erased when asked, its subject the proposal,
-- as a task's is. Its body and its revisions are the coop's text, as a
-- document's content is, and the log carries their hashes.
INSERT INTO cella.personal (schema, tab, col, class, subject, owner) VALUES
  ('proposal', 'proposal', 'title', 'profile', 'id', 'proposal');
