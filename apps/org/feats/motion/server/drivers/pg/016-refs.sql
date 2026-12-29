-- A motion is a kind of record a Ref may name, as a body embeds its card
-- (architecture/shells.md, "Embeds").
SELECT cella.lets_refer('motions', 'motion');

-- An option's link is a Ref from its motion, in the role `options`, which
-- the proposal's entry states for every option linking a record (index.md,
-- "Options"), so the record's Linked from names the motion that weighs it.
-- A founding's, read from its carried rows: each carried motion whose
-- options link any, every link once, in the order of its id.
CREATE FUNCTION motion.carried_options(carried jsonb) RETURNS jsonb
LANGUAGE sql IMMUTABLE
BEGIN ATOMIC
  SELECT coalesce(jsonb_agg(jsonb_build_object('from', 'motions/' || x.motion, 'role', 'options', 'to', x.links)
                            ORDER BY x.motion COLLATE "C"), '[]')
  FROM (
    SELECT r.e ->> 'motion' AS motion, jsonb_agg(DISTINCT r.e -> 'link') AS links
    FROM jsonb_array_elements(carried -> 'tables') t(e)
    CROSS JOIN LATERAL jsonb_array_elements(t.e -> 'rows') r(e)
    WHERE t.e ->> 'table' = 'motion.option' AND jsonb_typeof(r.e -> 'link') = 'string'
    GROUP BY r.e ->> 'motion'
  ) x;
END;

SELECT cella.lets_ref('motions', 'options', 'offers it as an option', 'motion', 'motion.carried_options(jsonb)');
