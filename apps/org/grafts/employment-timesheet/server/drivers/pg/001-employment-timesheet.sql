CREATE SCHEMA employment_timesheet;

-- Whose time an entry is, where it is a worker's: theirs on a day of their
-- employment, never before their hire nor after they leave. An entry of
-- no worker's, a member's who is not employed, is membership-timesheet's to
-- judge.
CREATE FUNCTION employment_timesheet.whose() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT FROM employment.worker w WHERE w.address = NEW.member) AND NOT employment.employed(NEW.member, NEW.day) THEN
    RAISE EXCEPTION 'the member is not employed on %: a worker logs time while employed', NEW.day
      USING ERRCODE = 'triggered_action_exception';
  END IF;
  RETURN NEW;
END
$$;

CREATE TRIGGER worker BEFORE INSERT ON timesheet.entry
  FOR EACH ROW EXECUTE FUNCTION employment_timesheet.whose();

GRANT USAGE ON SCHEMA employment_timesheet TO cella_app, cella_guards;
