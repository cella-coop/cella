-- What follows an approval cites its motion: the distribution that posts
-- the split, and each credit of the shares an associate's part buys.
-- Each settles only once that motion moved to approve this distribution
-- and, through motion.cites, closed and passed.
INSERT INTO cella.guard (op, fn, owner) VALUES
  ('returns:distribution:distribute', 'motion_returns.approves(jsonb)', 'motion-returns'),
  ('returns:part:employ', 'motion_returns.approves(jsonb)', 'motion-returns');
SELECT motion.register_cite('returns:distribution:distribute', 'approve-distribution', 'motion-returns');
SELECT motion.register_cite('returns:part:employ', 'approve-distribution', 'motion-returns');
