CREATE SCHEMA meeting_motion;

-- An agenda item that tables a motion: the item by its id and its
-- meeting's, the motion by its, with no foreign key into either feat.
-- An item tables one motion at most; a motion may be tabled at
-- several meetings, as one is discussed in coordination before its
-- assembly votes. A link, no record of its own: it keeps no circle and
-- reads where its item and its motion both read, by core's policy ends.
CREATE TABLE meeting_motion.tabled (
  item bigint PRIMARY KEY,
  meeting text NOT NULL,
  motion text NOT NULL
);
COMMENT ON TABLE meeting_motion.tabled IS 'link: item = meeting.item.id, motion = motion.motion.id';

CREATE INDEX ON meeting_motion.tabled (meeting);
CREATE INDEX ON meeting_motion.tabled (motion);

-- Both sides resolve: the item is on its meeting's agenda, and the
-- motion exists; and in a write, the motion is one its member reads,
-- judged as they read it, never as the write's transaction does, which
-- sees every circle. A motion they do not read is refused as one not
-- there, in the same words, so the refusal tells no more than that and
-- names no title.
CREATE FUNCTION meeting_motion.resolves() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NOT EXISTS (SELECT FROM meeting.agenda i WHERE i.id = NEW.item AND i.meeting = NEW.meeting) THEN
    RAISE EXCEPTION '% has no item %', NEW.meeting, NEW.item USING ERRCODE = 'triggered_action_exception';
  END IF;
  IF NOT EXISTS (SELECT FROM motion.docket d WHERE d.id = NEW.motion) THEN
    RAISE EXCEPTION 'no motion %', NEW.motion USING ERRCODE = 'triggered_action_exception';
  END IF;
  IF cella.writing() AND NOT EXISTS (
    SELECT FROM motion.docket d WHERE d.id = NEW.motion AND d.circle = ANY ((SELECT circle.reads('{motion}'))::text[])
  ) THEN
    RAISE EXCEPTION 'no motion %', NEW.motion
      USING ERRCODE = 'triggered_action_exception';
  END IF;
  RETURN NEW;
END
$$;

CREATE TRIGGER resolves BEFORE INSERT OR UPDATE ON meeting_motion.tabled
  FOR EACH ROW EXECUTE FUNCTION meeting_motion.resolves();

GRANT USAGE ON SCHEMA meeting_motion TO cella_app, cella_guards;
GRANT SELECT, INSERT ON meeting_motion.tabled TO cella_app;
GRANT SELECT ON meeting_motion.tabled TO cella_guards;
