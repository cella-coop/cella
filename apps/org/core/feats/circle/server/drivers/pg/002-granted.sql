-- A revoked mandate stays revoked, from its day or an earlier one, and
-- its grant never changes; nor does a right's, nor open books' values,
-- nor a publication, nor the particulars.
CREATE FUNCTION circle.stays_granted() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF (to_jsonb(NEW) - 'revoked') IS DISTINCT FROM (to_jsonb(OLD) - 'revoked')
    OR (OLD.revoked IS NOT NULL AND (NEW.revoked IS NULL OR NEW.revoked > OLD.revoked)) THEN
    RAISE EXCEPTION '% % of % keeps its grant, and stays revoked', TG_ARGV[0], OLD.id, to_jsonb(OLD) ->> TG_ARGV[1]
      USING ERRCODE = 'triggered_action_exception';
  END IF;
  RETURN NEW;
END
$$;

CREATE TRIGGER stays_granted BEFORE UPDATE ON circle.mandate
  FOR EACH ROW EXECUTE FUNCTION circle.stays_granted('mandate', 'grantee');
CREATE TRIGGER stays_granted BEFORE UPDATE ON circle.right
  FOR EACH ROW EXECUTE FUNCTION circle.stays_granted('right', 'right');
CREATE TRIGGER stays_granted BEFORE UPDATE ON circle.disclosure
  FOR EACH ROW EXECUTE FUNCTION circle.stays_granted('disclosure', 'policy');
CREATE TRIGGER stays_granted BEFORE UPDATE ON circle.publication
  FOR EACH ROW EXECUTE FUNCTION circle.stays_granted('publication', 'policy');
CREATE TRIGGER stays_granted BEFORE UPDATE ON circle.particulars
  FOR EACH ROW EXECUTE FUNCTION circle.stays_granted('particulars', 'policy');

-- A mandate and a right are written by circle's own functions alone, which
-- run as their owner (`circle.issue`, `circle.give`, `circle.copy`,
-- `circle.revoke`, `circle.revoke_right`): the app role holds no insert,
-- update or delete on either.
GRANT INSERT, UPDATE (revoked) ON circle.disclosure, circle.publication, circle.particulars TO cella_app;
-- A disclosure rule's values for a view end with its rule's row, and never change.
GRANT INSERT ON circle.disclosure_view TO cella_app;
-- Who counted on the motion that adopted a policy, kept once and never changed.
GRANT INSERT ON circle.electorate TO cella_app;

-- A batch mandate's terms are its grant's, and never change: the app
-- role inserts them and updates nothing.
GRANT INSERT ON circle.batch TO cella_app;

-- A circle's value of a setting keeps what its rule set, and stays revoked.
CREATE TRIGGER stays_granted BEFORE UPDATE ON circle.setting_value
  FOR EACH ROW EXECUTE FUNCTION circle.stays_granted('setting value', 'policy');

GRANT INSERT, UPDATE (revoked) ON circle.setting_value TO cella_app;

-- A command a rule made human-only stays so on the rule's days, and
-- stays revoked.
CREATE TRIGGER stays_granted BEFORE UPDATE ON circle.human_only
  FOR EACH ROW EXECUTE FUNCTION circle.stays_granted('human-only command', 'policy');

GRANT INSERT, UPDATE (revoked) ON circle.human_only TO cella_app;
