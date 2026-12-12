-- A motion's options (index.md, "Options"): what a proposal must offer,
-- the files its options attach, and that only the chosen option's
-- actions are carried out.

-- A motion's owning circle and the person its files concern, its
-- proposer, whose words its options are; null for no such motion. A
-- motion takes attachments, core blob's: each a blob of class profile
-- about its proposer, tied to `motions/<id>` in its circle, attached by
-- its proposal to the option naming it, or later by blob's own command,
-- whoever may propose in its circle attaching (blob's index.md,
-- "Attachments socket").
CREATE FUNCTION motion.holding(id text) RETURNS jsonb
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT jsonb_build_object('circle', m.circle, 'subject', m.proposer)
  FROM motion.motion m
  WHERE m.id = holding.id;
END;

SELECT blob.lets_attach('motions', 'propose', 'profile', 'motion.holding(text)', 'motion');

-- motion:motion:propose — the motion offers as many options as its
-- payload names; in a motion of two or more, each action names the
-- option it belongs to; and each file an option names was attached to
-- the motion by this write, of class profile and about its proposer
-- (`blob.stored`). The first found refuses.
CREATE FUNCTION motion.offers(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT x.r FROM (
    SELECT 1 AS k, 0 AS n,
           'motion ' || d.id || ' offers ' || (SELECT count(*) FROM motion.option o WHERE o.motion = d.id)
             || ' options, not the ' || jsonb_array_length(coalesce(payload -> 'offered', '[]'))
             || ' its payload names. Propose it with the options it offers.' AS r
    FROM motion.motion d
    WHERE d.id = payload ->> 'motion'
      AND (SELECT count(*) FROM motion.option o WHERE o.motion = d.id) <> jsonb_array_length(coalesce(payload -> 'offered', '[]'))
    UNION ALL
    SELECT 2, a.n,
           'action ' || a.n || ' of motion ' || a.motion || ' names no option, and the motion offers '
             || (SELECT count(*) FROM motion.option o WHERE o.motion = a.motion) || '. Name the option each action belongs to.'
    FROM motion.action a
    WHERE a.motion = payload ->> 'motion' AND a.option IS NULL
      AND (SELECT count(*) FROM motion.option o WHERE o.motion = a.motion) > 1
    UNION ALL
    SELECT 3, o.n,
           'option ' || o.n || ' of motion ' || o.motion || ' names ' || o.attachment || ', which '
             || CASE WHEN t.id IS NULL THEN 'is attached to no motion of it' ELSE coalesce(blob.stored(t.blob, 'profile', o.proposer), '') END
             || '. Attach its file to the motion as it is proposed.'
    FROM motion.option o
    LEFT JOIN blob.attachment t ON t.id = o.attachment AND t.record = 'motions/' || o.motion
    WHERE o.motion = payload ->> 'motion' AND o.attachment IS NOT NULL
      AND (t.id IS NULL OR blob.stored(t.blob, 'profile', o.proposer) IS NOT NULL)
  ) x
  ORDER BY x.k, x.n
  LIMIT 1;
END;

INSERT INTO cella.guard (op, fn, owner) VALUES ('motion:motion:propose', 'motion.offers(jsonb)', 'motion');

-- Every write in motion.cites — one carrying out what a motion of
-- options decides is of the option it chose, or the motion's own: where
-- the cited motion carries actions of a kind the write carries out (by
-- `motion.carries`' `op`), the one its payload's `n` names or every one
-- where it names none, and none of them runs (`motion.actions`' `runs`),
-- it is refused. A cited write no kind carries out is not judged.
-- Registered as every guard covering the list is, so it attaches to the
-- actions listed before and after.
CREATE FUNCTION motion.chose(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT 'motion ' || d.id || ' chose ' || coalesce('option ' || motion.chosen(d.id), 'none of its options')
    || ', and its actions to ' || c.kind || ' are its other options''. Carry out what the motion chose.'
  FROM motion.motion d
  JOIN motion.carries c ON c.op = cella.action()
  WHERE d.id = payload ->> 'motion'
    AND EXISTS (
      SELECT FROM motion.action a
      WHERE a.motion = d.id AND a.kind = c.kind AND (payload ->> 'n' IS NULL OR a.n = (payload ->> 'n')::integer)
    )
    AND NOT EXISTS (
      SELECT FROM motion.action a
      WHERE a.motion = d.id AND a.kind = c.kind AND (payload ->> 'n' IS NULL OR a.n = (payload ->> 'n')::integer)
        AND (a.option IS NULL OR a.option IS NOT DISTINCT FROM motion.chosen(d.id))
    )
  ORDER BY c.kind
  LIMIT 1;
END;

SELECT motion.register_cite_guard('motion.chose(jsonb)', 'motion');
