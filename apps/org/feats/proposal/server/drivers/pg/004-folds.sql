-- How each action that writes the proposal feat's schema applies to the
-- state before it (architecture.md, "Folds").

-- proposal:proposal:draft: the proposal under the id the entry names, in
-- its circle, authored jointly by the circle it names, if any, its title
-- as its commitment, a draft made on the entry's day, its actor its
-- first author.
CREATE FUNCTION proposal.fold_draft(entry jsonb) RETURNS void
LANGUAGE plpgsql AS $$
DECLARE
  p jsonb := entry -> 'payload';
BEGIN
  INSERT INTO proposal.proposal (id, circle, title, joint, state, created)
  VALUES (p ->> 'proposal', p ->> 'circle',
          cella.commits('proposal.proposal.title', p ->> 'proposal', (entry ->> 'n')::bigint, p -> 'title'),
          p ->> 'joint', 'draft', (entry ->> 'date')::date);
  INSERT INTO proposal.author (proposal, person, joined) VALUES (p ->> 'proposal', entry ->> 'actor', (entry ->> 'date')::date);
END
$$;

-- proposal:proposal:revise: the revision its entry numbers, the body the
-- proposal holds frozen on the entry's day with its note; a body hashing
-- otherwise than the entry says is refused, naming both.
CREATE FUNCTION proposal.fold_revise(entry jsonb) RETURNS void
LANGUAGE plpgsql AS $$
DECLARE
  p jsonb := entry -> 'payload';
  made text;
BEGIN
  INSERT INTO proposal.revision (proposal, n, revised, note, snapshot)
  SELECT x.id, (p ->> 'revision')::integer, (entry ->> 'date')::date, coalesce(p ->> 'note', ''), x.body
  FROM proposal.proposal x WHERE x.id = p ->> 'proposal'
  RETURNING encode(hash, 'hex') INTO made;
  IF made IS DISTINCT FROM p ->> 'hash' THEN
    RAISE EXCEPTION 'proposal: entry % revises % as %, where the fold finds %', entry ->> 'n', p ->> 'proposal', p ->> 'hash', coalesce(made, 'no text');
  END IF;
END
$$;

-- proposal:proposal:publish: the proposal open on the entry's day.
CREATE FUNCTION proposal.fold_publish(entry jsonb) RETURNS void
LANGUAGE sql
BEGIN ATOMIC
  UPDATE proposal.proposal SET state = 'open', opened = (fold_publish.entry ->> 'date')::date
  WHERE id = fold_publish.entry -> 'payload' ->> 'proposal';
END;

-- proposal:proposal:withdraw: the proposal withdrawn on the entry's day.
CREATE FUNCTION proposal.fold_withdraw(entry jsonb) RETURNS void
LANGUAGE sql
BEGIN ATOMIC
  UPDATE proposal.proposal SET state = 'withdrawn', ended = (fold_withdraw.entry ->> 'date')::date
  WHERE id = fold_withdraw.entry -> 'payload' ->> 'proposal';
END;

-- proposal:author:add: the person its entry names an author from the
-- entry's day.
CREATE FUNCTION proposal.fold_author_add(entry jsonb) RETURNS void
LANGUAGE sql
BEGIN ATOMIC
  INSERT INTO proposal.author (proposal, person, joined)
  VALUES (fold_author_add.entry -> 'payload' ->> 'proposal', fold_author_add.entry -> 'payload' ->> 'person', (fold_author_add.entry ->> 'date')::date);
END;

-- proposal:proposal:adopt: the proposal adopted on the entry's day at
-- the revision its entry names, by the motion it cites.
CREATE FUNCTION proposal.fold_adopt(entry jsonb) RETURNS void
LANGUAGE sql
BEGIN ATOMIC
  UPDATE proposal.proposal
  SET state = 'adopted', ended = (fold_adopt.entry ->> 'date')::date,
      motion = fold_adopt.entry -> 'payload' ->> 'motion', adopted = (fold_adopt.entry -> 'payload' ->> 'revision')::integer
  WHERE id = fold_adopt.entry -> 'payload' ->> 'proposal';
END;

SELECT cella.lets_fold('proposal:proposal:draft', 1, 'proposal.fold_draft(jsonb)', 'proposal');
SELECT cella.lets_fold('proposal:proposal:revise', 1, 'proposal.fold_revise(jsonb)', 'proposal');
SELECT cella.lets_fold('proposal:proposal:publish', 1, 'proposal.fold_publish(jsonb)', 'proposal');
SELECT cella.lets_fold('proposal:proposal:withdraw', 1, 'proposal.fold_withdraw(jsonb)', 'proposal');
SELECT cella.lets_fold('proposal:author:add', 1, 'proposal.fold_author_add(jsonb)', 'proposal');
SELECT cella.lets_fold('proposal:proposal:adopt', 1, 'proposal.fold_adopt(jsonb)', 'proposal');

-- The version of each domain event proposal's commands make, which the
-- notary stamps on each of their entries (architecture.md, "Domain
-- events over time").
SELECT cella.lets_version('proposal:proposal:draft', 'drafted', 1);
SELECT cella.lets_version('proposal:proposal:publish', 'published', 1);
SELECT cella.lets_version('proposal:proposal:withdraw', 'withdrawn', 1);
SELECT cella.lets_version('proposal:proposal:adopt', 'adopted', 1);
