-- A write through a socket (architecture/plugins.md, "Attachments"): a core
-- feat's command onto a record of any feat, as blob's attaches to one,
-- needs the power the record's own feat, its host, names for it, over the
-- record's owning circle, as the host finds them (`cella.host`). The
-- actor holds it by a seat's mandate covering that circle, or by a right
-- over a record of their own, the person it concerns: a right lets each
-- act on what is their own, and a socket's command has no guard of the
-- host's to check that, so this one does. Refused, `refused` says by what
-- mandate, missing or exceeded, and what would fix it; the reason never
-- names the person the record concerns.
CREATE FUNCTION circle_person.hosted(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN x.h IS NULL THEN cella.action() || ' names no record of a kind whose feat takes it: name one whose feat plugs its socket'
    WHEN x.h ->> 'circle' IS NULL THEN cella.action() || ' concerns no record there is: a write names a record of the coop'
    WHEN circle_person.may(cella.actor(), x.h ->> 'power', NULL, x.h ->> 'circle', cella.verdict_date()) THEN NULL
    WHEN circle_person.entitled(cella.actor(), x.h ->> 'power', NULL, cella.verdict_date())
      THEN CASE WHEN x.h ->> 'subject' = cella.actor() THEN NULL
        ELSE 'the actor holds ' || (x.h ->> 'power') || ' as a right, over a record of their own, and this record is not theirs: '
          || 'a mandate for ' || (x.h ->> 'power') || ' over ' || (x.h ->> 'circle') || '''s records would allow it' END
    ELSE circle_person.refused(cella.actor(), x.h ->> 'power', NULL, x.h ->> 'circle', cella.verdict_date())
  END
  FROM (SELECT cella.host(cella.action(), payload ->> 'record') AS h) x;
END;

-- The guard attaches to every socket's command: those core's feats
-- declared before this graft migrated, and every one declared after.
INSERT INTO cella.guard (op, fn, owner)
SELECT s.op, 'circle_person.hosted(jsonb)'::regprocedure, 'circle-person' FROM cella.socket s;

CREATE FUNCTION circle_person.socketed() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  INSERT INTO cella.guard (op, fn, owner)
  VALUES (NEW.op, 'circle_person.hosted(jsonb)', 'circle-person');
  RETURN NULL;
END
$$;

CREATE TRIGGER socketed AFTER INSERT ON cella.socket
  FOR EACH ROW EXECUTE FUNCTION circle_person.socketed();
