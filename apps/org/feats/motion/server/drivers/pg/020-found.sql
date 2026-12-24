-- Motion's part of a coop's founding, the log's first entry: its founding
-- motion (`motion:motion:found`), whose state the founding's write runs
-- inside its own and whose fold the founding's own fold calls.

-- motion:motion:found — a part of the founding, never a write of its
-- own: settled alone, whatever the log holds, it is refused, so no
-- founding motion closes but with the founding's other parts. Run inside
-- the founding's write, as the founding's op, this guard never judges
-- it; its state reads the log empty, and the founding's own guard judges
-- the rest: that the motion carried, and that every founder sat in the
-- root with a vote and gave a stance on it.
CREATE FUNCTION motion.founds(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT 'motion''s part of a founding, the founding motion, is never a write of its own: it is written inside the founding''s write, the log''s first entry. Found the coop through membership-motion:scope:found.'::text;
END;

INSERT INTO cella.guard (op, fn, owner) VALUES
  ('motion:motion:found', 'motion.founds(jsonb)', 'motion');

-- motion:motion:found, and the founding whose own fold calls it: the
-- motion its entry carries, proposed by `motion.fold_proposal` by the
-- proposer it names on the entry's day, its roll fixed; each stance it
-- carries by its receipt on that day, as its commitment where the ballot
-- is secret; the motion closed that day at the cutoff it carries, its
-- roll counted; and each policy it names copied into the procedure it
-- makes and kept with the electorate, as an adoption's fold copies them.
CREATE FUNCTION motion.fold_founding(entry jsonb) RETURNS void
LANGUAGE plpgsql AS $$
DECLARE
  p jsonb := entry -> 'payload';
  n bigint := (entry ->> 'n')::bigint;
  on_day date := (entry ->> 'date')::date;
  a jsonb;
BEGIN
  PERFORM motion.fold_proposal(n, p ->> 'proposer', on_day, p);
  INSERT INTO motion.vote (receipt, motion, member, stance, at)
  SELECT (s ->> 'receipt')::bigint, p ->> 'motion', s ->> 'member',
         CASE WHEN jsonb_typeof(s -> 'stance') = 'object'
              THEN cella.commits('motion.vote.stance', s ->> 'member', n, s -> 'stance')
              ELSE s ->> 'stance' END,
         on_day
  FROM jsonb_array_elements(coalesce(p -> 'votes', '[]')) s;
  UPDATE motion.motion SET closed = on_day, cutoff = (p ->> 'cutoff')::bigint WHERE id = p ->> 'motion';
  PERFORM motion.count(p ->> 'motion');
  FOR a IN SELECT x FROM jsonb_array_elements(coalesce(p -> 'policies', '[]')) x LOOP
    PERFORM motion.procedure_from(a ->> 'policy');
    PERFORM motion.elect(a ->> 'policy');
  END LOOP;
END
$$;

SELECT cella.lets_fold('motion:motion:found', 1, 'motion.fold_founding(jsonb)', 'motion');
SELECT cella.lets_version('motion:motion:found', 'proposed', 1);
SELECT cella.lets_version('motion:motion:found', 'voted', 1);
SELECT cella.lets_version('motion:motion:found', 'closed', 1);
SELECT cella.lets_version('motion:motion:found', 'adopted', 1);
