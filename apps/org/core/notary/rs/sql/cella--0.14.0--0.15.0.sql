-- cella 0.14.0 to 0.15.0: a call is one entry. A call of several items
-- is judged item by item, each opened by `cella.item` first in a
-- savepoint of its own and judged by `cella.judge` last in it,
-- and settled by `cella.submit(op, items, refused, actor, signed,
-- atomic)` as one entry, signed once, its logged payload holding the call
-- under `$call`: each applied item as it is logged and each refused one
-- as its reason and fix. `cella.about` names the records of each item of
-- a call; an entry before 0.15.0 holds no `$call`, so its ids, and the
-- index of them, stand. `ALTER EXTENSION cella UPDATE` runs it, with the
-- 0.15.0 library loaded.

CREATE FUNCTION cella.item(place integer) RETURNS void
STRICT VOLATILE SECURITY DEFINER
SET search_path TO pg_catalog, pg_temp
LANGUAGE c
AS 'MODULE_PATHNAME', 'item_wrapper';

CREATE FUNCTION cella.judge(payload jsonb) RETURNS void
STRICT VOLATILE SECURITY DEFINER
SET search_path TO pg_catalog, pg_temp
LANGUAGE c
AS 'MODULE_PATHNAME', 'judge_wrapper';

CREATE FUNCTION cella.submit(
	op text,
	items jsonb,
	refused jsonb,
	actor text,
	signed jsonb,
	atomic boolean
) RETURNS TABLE (
	verdict bigint,
	state text,
	reason text
)
STRICT VOLATILE SECURITY DEFINER
SET search_path TO pg_catalog, pg_temp
LANGUAGE c
AS 'MODULE_PATHNAME', 'submit_call_wrapper';

CREATE OR REPLACE FUNCTION cella.about(op text, form jsonb) RETURNS text[]
LANGUAGE sql IMMUTABLE PARALLEL SAFE
RETURN ARRAY(
  SELECT c.item ->> u.k
  FROM jsonb_array_elements(CASE WHEN jsonb_typeof(form -> '$call') = 'array' THEN form -> '$call' ELSE '[]'::jsonb || form END)
    WITH ORDINALITY AS c(item, at)
  CROSS JOIN unnest(array_prepend(split_part(op, ':', 2), string_to_array(split_part(op, ':', 1), '-')))
    WITH ORDINALITY AS u(k, place)
  WHERE jsonb_typeof(c.item -> u.k) IN ('string', 'number')
  ORDER BY c.at, u.place
);
