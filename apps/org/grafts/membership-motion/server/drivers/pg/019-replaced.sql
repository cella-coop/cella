-- What each change a closed motion carried out replaced, kept in this
-- graft's own rows so a reader of the motion reads it under their
-- row-level policies, never through the log: one row for the first
-- settled entry of core's circles that names the motion and carries a
-- `was`, by its op, the circle or role it changed (`subject`) and the
-- group, item or feature it set, or none (`what`), with the value it
-- replaced as the entry says. A forgone entry keeps none. A link, no
-- record of its own: it keeps no circle and reads where its motion
-- reads, by core's policy ends.
CREATE TABLE membership_motion.replaced (
  motion text NOT NULL,
  op text NOT NULL,
  subject text NOT NULL,
  what text NOT NULL,
  was jsonb,
  PRIMARY KEY (motion, op, subject, what)
);
COMMENT ON TABLE membership_motion.replaced IS 'link: motion = motion.motion.id';
GRANT SELECT, INSERT ON membership_motion.replaced TO cella_app;
GRANT SELECT ON membership_motion.replaced TO cella_guards;

-- Keeps what a change of `op` replaced, from its payload, where it names
-- the motion that carried it; nothing where it names none, or where an
-- earlier change of the motion's already kept that row. The graft's
-- `carried` calls it in each change's own state, before its entry, and
-- its fold from the logged payload, so the two rows are one.
CREATE FUNCTION membership_motion.keep_replaced(op text, payload jsonb) RETURNS void
LANGUAGE sql
BEGIN ATOMIC
  INSERT INTO membership_motion.replaced (motion, op, subject, what, was)
  SELECT d.id, keep_replaced.op,
         coalesce(payload ->> 'role', payload ->> 'circle'),
         coalesce(payload ->> 'group', payload ->> 'item', payload ->> 'feature', ''),
         payload -> 'was'
  FROM motion.docket d
  WHERE d.id = payload ->> 'motion' AND payload ? 'was'
  ON CONFLICT DO NOTHING;
END;

-- circle:circle:amend, circle:circle:arrange, circle:circle:show,
-- circle:circle:hide-item, circle:circle:enable and circle:role:amend,
-- once core's fold has the change: what it replaced, where it names the
-- motion that carried it.
CREATE FUNCTION membership_motion.fold_replaced(entry jsonb) RETURNS void
LANGUAGE plpgsql AS $$
BEGIN
  PERFORM membership_motion.keep_replaced(entry ->> 'op', entry -> 'payload');
END
$$;

SELECT cella.lets_fold('circle:circle:amend', 1, 'membership_motion.fold_replaced(jsonb)', 'membership-motion');
SELECT cella.lets_fold('circle:circle:arrange', 1, 'membership_motion.fold_replaced(jsonb)', 'membership-motion');
SELECT cella.lets_fold('circle:circle:show', 1, 'membership_motion.fold_replaced(jsonb)', 'membership-motion');
SELECT cella.lets_fold('circle:circle:hide-item', 1, 'membership_motion.fold_replaced(jsonb)', 'membership-motion');
SELECT cella.lets_fold('circle:circle:enable', 1, 'membership_motion.fold_replaced(jsonb)', 'membership-motion');
SELECT cella.lets_fold('circle:role:amend', 1, 'membership_motion.fold_replaced(jsonb)', 'membership-motion');

-- The version of the graft's own domain event, `replaced`, which its
-- evolve makes of each change (shared/models/evolve.ts), stamped on each
-- entry of the change's op (architecture/record-changes.md, "Domain events over time").
SELECT cella.lets_version('circle:circle:amend', 'replaced', 1);
SELECT cella.lets_version('circle:circle:arrange', 'replaced', 1);
SELECT cella.lets_version('circle:circle:show', 'replaced', 1);
SELECT cella.lets_version('circle:circle:hide-item', 'replaced', 1);
SELECT cella.lets_version('circle:circle:enable', 'replaced', 1);
SELECT cella.lets_version('circle:role:amend', 'replaced', 1);
