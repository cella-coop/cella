-- Membership's part of a coop's founding, the log's first entry: its
-- founders' memberships (`membership:member:found`), whose state the
-- founding's write runs inside its own and whose fold the founding's own
-- fold calls.

-- membership:member:found — a part of the founding, never a write of its
-- own: settled alone, whatever the log holds, it is refused, so no
-- founder is a member but with the founding's other parts and under its
-- own guard. Run inside the founding's write, as the founding's op, this
-- guard never judges it; its state reads the log empty, and the
-- founding's own guard judges the rest.
CREATE FUNCTION membership.founds(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT 'membership''s part of a founding, the founders'' memberships, is never a write of its own: it is written inside the founding''s write, the log''s first entry. Found the coop through membership-motion:scope:found.'::text;
END;

INSERT INTO cella.guard (op, fn, owner) VALUES
  ('membership:member:found', 'membership.founds(jsonb)', 'membership');

-- membership:member:found, and the founding whose own fold calls it: each
-- founder its entry carries under `founders`, active, invited and a
-- member since the entry's day, holding the shares it names.
CREATE FUNCTION membership.fold_founders(entry jsonb) RETURNS void
LANGUAGE plpgsql AS $$
DECLARE
  on_day date := (entry ->> 'date')::date;
BEGIN
  INSERT INTO membership.member (address, status, since, shares, invited)
  SELECT f ->> 'member', 'active', on_day, (f ->> 'shares')::integer, on_day
  FROM jsonb_array_elements(coalesce(entry -> 'payload' -> 'founders', '[]')) f;
END
$$;

SELECT cella.lets_fold('membership:member:found', 1, 'membership.fold_founders(jsonb)', 'membership');
SELECT cella.lets_version('membership:member:found', 'invited', 1);
SELECT cella.lets_version('membership:member:found', 'admitted', 1);
