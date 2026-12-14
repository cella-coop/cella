-- A share goes to an active member as membership says one is, on the
-- verdict date (`membership.active`), not by a copy of its status.
CREATE OR REPLACE FUNCTION membership_project.within() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  budget bigint;
  archived date;
  shared bigint;
  priced char(3);
BEGIN
  IF NOT membership.active(NEW.member, cella.verdict_date()) THEN
    RAISE EXCEPTION 'a crew member named is no active member: a project''s crew is of active members' USING ERRCODE = 'triggered_action_exception';
  END IF;
  SELECT cella.minor(p.budget), p.archived, p.currency INTO budget, archived, priced FROM project.project p WHERE p.id = NEW.project FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'no project %', NEW.project USING ERRCODE = 'triggered_action_exception';
  END IF;
  IF archived IS NOT NULL THEN
    RAISE EXCEPTION '% was archived on %', NEW.project, archived USING ERRCODE = 'triggered_action_exception';
  END IF;
  IF budget IS NULL THEN
    RAISE EXCEPTION '% has no budget to share', NEW.project USING ERRCODE = 'triggered_action_exception';
  END IF;
  -- A share is in its project's budget's currency, so the shares it sums
  -- and the budget they come out of are like with like.
  IF NEW.currency <> priced THEN
    RAISE EXCEPTION 'a share in % is not in %''s budget''s currency, %, and foreign exchange is not yet supported: grant it in %',
      NEW.currency, NEW.project, priced, priced
      USING ERRCODE = 'triggered_action_exception';
  END IF;
  SELECT coalesce(sum(cella.minor(s.amount)), 0) INTO shared FROM membership_project.share s WHERE s.project = NEW.project;
  IF shared + cella.minor(NEW.amount) > budget THEN
    RAISE EXCEPTION 'a share of % cents exceeds what is left of %''s budget, % of % cents',
      cella.minor(NEW.amount), NEW.project, budget - shared, budget
      USING ERRCODE = 'triggered_action_exception';
  END IF;
  RETURN NEW;
END
$$;
