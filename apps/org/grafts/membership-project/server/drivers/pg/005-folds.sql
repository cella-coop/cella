-- How each action of membership-project applies to the state before it
-- (architecture.md, "Folds").

-- membership-project:project:share: the share under the id the entry
-- names, of the amount it names in the currency it names, the coop's base
-- where it names none, to its member from its project's budget, granted
-- on the day it names; the graft's trigger judges it
-- against the member and the pot again, as it did when it was granted.
CREATE FUNCTION membership_project.fold_share(entry jsonb) RETURNS void
LANGUAGE sql
BEGIN ATOMIC
  INSERT INTO membership_project.share (id, project, member, currency, amount, granted)
  VALUES ((fold_share.entry -> 'payload' ->> 'share')::bigint, fold_share.entry -> 'payload' ->> 'project',
          fold_share.entry -> 'payload' ->> 'member', coalesce(fold_share.entry -> 'payload' ->> 'currency', cella.base()),
          cella.amount((fold_share.entry -> 'payload' ->> 'amount')::bigint),
          (fold_share.entry -> 'payload' ->> 'granted')::date);
END;

SELECT cella.lets_fold('membership-project:project:share', 1, 'membership_project.fold_share(jsonb)', 'membership-project');

-- membership-project:project:place: who leads the project, under the
-- member the entry names, or no one where it names none, and who else
-- is on it, replaced whole by the members it lists; the graft's trigger
-- refuses one not an active member on the entry's day, as it did.
CREATE FUNCTION membership_project.fold_place(entry jsonb) RETURNS void
LANGUAGE sql
BEGIN ATOMIC
  DELETE FROM membership_project.lead WHERE project = fold_place.entry -> 'payload' ->> 'project';
  INSERT INTO membership_project.lead (project, member)
  SELECT fold_place.entry -> 'payload' ->> 'project', fold_place.entry -> 'payload' ->> 'lead'
  WHERE fold_place.entry -> 'payload' ->> 'lead' IS NOT NULL;
  DELETE FROM membership_project.member WHERE project = fold_place.entry -> 'payload' ->> 'project';
  INSERT INTO membership_project.member (project, member)
  SELECT fold_place.entry -> 'payload' ->> 'project', m
  FROM jsonb_array_elements_text(coalesce(fold_place.entry -> 'payload' -> 'members', '[]')) m;
END;

SELECT cella.lets_fold('membership-project:project:place', 1, 'membership_project.fold_place(jsonb)', 'membership-project');

-- membership-project:project:crew, the same op before its rename to
-- place, which writes nothing now: the entries the log already holds of
-- it fold as place's do (architecture.md, "V. Evolution").
SELECT cella.lets_fold('membership-project:project:crew', 1, 'membership_project.fold_place(jsonb)', 'membership-project');

-- The version of each of its own domain events its folds make of an
-- entry, which the notary stamps on each entry of the op and its evolve
-- makes (architecture.md, "Domain events over time";
-- shared/models/evolve.ts): a share's, `shared`, a project's members
-- placed, `placed`, and `crewed`, the same as the op wrote it before its
-- rename, frozen at v1.
SELECT cella.lets_version('membership-project:project:share', 'shared', 1);
SELECT cella.lets_version('membership-project:project:place', 'placed', 1);
SELECT cella.lets_version('membership-project:project:crew', 'crewed', 1);
