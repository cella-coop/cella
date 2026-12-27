-- How each action of membership-project applies to the state before it
-- (architecture/commands.md, "Folds").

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

-- membership-project:project:place: who leads the project and who else
-- is on it, as core's tenures held for it: the tenures its entry carries,
-- `tenures`, ended and seated again by their seat ids on the entry's day
-- by core's `circle.fold_tenures`, as core's published tenure write made
-- them.
CREATE FUNCTION membership_project.fold_place(entry jsonb) RETURNS void
LANGUAGE sql
BEGIN ATOMIC
  SELECT circle.fold_tenures(fold_place.entry);
END;

SELECT cella.lets_fold('membership-project:project:place', 1, 'membership_project.fold_place(jsonb)', 'membership-project');

-- membership-project:project:crew, the same op before its rename to
-- place, which writes nothing now: the entries the log already holds of
-- it fold as place's do, carrying no tenures (architecture/axioms.md, "V.
-- Evolution").

SELECT cella.lets_fold('membership-project:project:crew', 1, 'membership_project.fold_place(jsonb)', 'membership-project');

-- The version of each of its own domain events its folds make of an
-- entry, which the notary stamps on each entry of the op and its evolve
-- makes (architecture/record-changes.md, "Domain events over time";
-- shared/models/evolve.ts): a share's, `shared`, a project's members
-- placed, `placed`, and `crewed`, the same as the op wrote it before its
-- rename, frozen at v1.
SELECT cella.lets_version('membership-project:project:share', 'shared', 1);
SELECT cella.lets_version('membership-project:project:place', 'placed', 1);
SELECT cella.lets_version('membership-project:project:crew', 'crewed', 1);
