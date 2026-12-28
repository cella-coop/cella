-- What employment bars of a circle membership on a day, as core's
-- circle-person asks each kind of person (`circle_person.counts`): an
-- employee is a member of their working circle while employed, so outside
-- the root circle, whose members are the membership feat's to judge, the
-- circle membership a hire gave does not count on a day its worker is not
-- employed (`employment.employed`), before their contract starts or after
-- its last day, unless another circle membership of theirs in that circle
-- runs on the day: a plain one, a role's tenure there, or a role of theirs
-- seated there. So a fixed term that lapses ends what its worker holds as
-- a member of their working circle with no write and no motion, and a
-- past day reads who was employed then. The reason names the circle's
-- rule and never the person, and is null where employment bars nothing.
CREATE FUNCTION employment.standing(person text, circle text, day date) RETURNS text
LANGUAGE sql STABLE
RETURN CASE
  WHEN standing.circle IS NOT DISTINCT FROM circle.assembly() THEN NULL
  WHEN EXISTS (
    SELECT FROM employment.worker w
    JOIN circle.member m ON m.id = w.membership
    WHERE w.address = standing.person AND m.circle = standing.circle
      AND NOT employment.employed(w.address, standing.day)
  )
  AND NOT EXISTS (
    SELECT FROM circle.member m
    WHERE m.circle = standing.circle AND m.person = standing.person AND m.role IS NULL
      AND (m.since IS NULL OR m.since <= standing.day) AND (m.until IS NULL OR m.until > standing.day)
      AND NOT EXISTS (SELECT FROM employment.worker w WHERE w.membership = m.id)
  )
  AND NOT EXISTS (
    SELECT FROM circle.tenure t
    WHERE t.holder = standing.person AND t.held IS NULL
      AND (t.since IS NULL OR t.since <= standing.day) AND (t.until IS NULL OR t.until > standing.day)
      AND (t.circle = standing.circle OR EXISTS (
        SELECT FROM circle.member r
        WHERE r.circle = standing.circle AND r.role = t.role AND r.person IS NULL
          AND (r.since IS NULL OR r.since <= standing.day) AND (r.until IS NULL OR r.until > standing.day)
      ))
  )
    THEN 'its circle membership from a hire counts while the employment runs'
END;

SELECT circle_person.register_standing('employment.standing(text, text, date)', 'employment');
