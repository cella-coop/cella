-- What a motion may decide of a year's split, registered with the
-- motion feat so its New form offers it: approving a drafted
-- distribution, picked from those this graft adds to the form
-- (`options`).
SELECT motion.register_carries('distribution', 'Approve a year''s distribution', '[{"name": "distribution", "label": "Distribution", "type": "text", "options": "distributions"}]', 'returns:distribution:approve', 'motion-returns');

-- motion:motion:propose — each action to approve a distribution names
-- a draft not yet approved.
CREATE FUNCTION motion_returns.asks_to_approve(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT r FROM (
    SELECT CASE
      WHEN l.id IS NULL THEN 'no distribution ' || coalesce(m.args ->> 'distribution', 'is named') || ' to approve'
      WHEN l.approved IS NOT NULL THEN l.id || ' was approved on ' || to_char(l.approved, 'YYYY-MM-DD')
    END AS r
    FROM motion.action m
    LEFT JOIN returns.distribution l ON l.id = m.args ->> 'distribution'
    WHERE m.motion = payload ->> 'motion' AND m.kind = 'distribution'
  ) x
  WHERE r IS NOT NULL
  LIMIT 1;
END;

INSERT INTO cella.guard (op, fn, owner) VALUES ('motion:motion:propose', 'motion_returns.asks_to_approve(jsonb)', 'motion-returns');
