-- The worker cooperative corporation in California: a cooperative
-- corporation under California's Cooperative Corporation Law,
-- Corporations Code §12200 ff., that elects in its articles to be
-- governed as a worker cooperative (§12310.5), its patrons its
-- worker-members (§12243(b), §12253.5); and its default policies, in the
-- SCOP SARL's order: the procedures, the mandates of every circle's members, the
-- assembly's collective mandates and the open mandates, whose grantee the org names. California's law sets
-- no floor on the surplus, so it offers no rule. Each names the law it
-- states, by its section, or none where it is cella's practice, worded as
-- the SCOP SARL's are. Every source is the building lane's reading of the
-- Corporations Code through california.public.law, not settled law: none
-- is reviewed by a coop lawyer yet (_corpus/doc/forms.md). Its assembly,
-- the members' meeting, is the circle `ag`, as the form's founding makes
-- its root.
INSERT INTO policy.form (id, label, region) VALUES ('worker-coop-ca', 'Worker cooperative corporation', 'California');

SELECT policy.offer('worker-coop-ca', 'consent', 'procedure',
  'By {procedure: consent}, a motion is decided by {method: consent}, with a quorum of {quorum: none}: it passes if no member on its roll objects at its close',
  'A motion passes if no one objects.', NULL, NULL);
SELECT policy.offer('worker-coop-ca', 'majority', 'procedure',
  'By {procedure: majority}, a motion is decided by a {method: majority} of the votes cast, with a quorum of {quorum: none}: it passes with more for than against',
  'A motion passes with more for than against.', NULL, NULL);
SELECT policy.offer('worker-coop-ca', 'two-thirds', 'procedure',
  'By {procedure: two-thirds}, a motion is decided by a {method: majority} of {share: 2/3} of the votes cast, with a quorum of {quorum: none}',
  NULL, NULL, NULL);
SELECT policy.offer('worker-coop-ca', 'election', 'procedure',
  'By {procedure: election}, a person is elected or removed by a {method: majority} of the votes cast, with a quorum of {quorum: none}, by {ballot: secret} ballot',
  NULL, NULL, NULL);
SELECT policy.offer('worker-coop-ca', 'ordinary', 'procedure',
  'By the {label: ordinary assembly}''s procedure, {procedure: ordinary}, a motion is decided by a {method: majority} of the votes cast, with a quorum of {quorum: 1/3} of the members on its roll',
  NULL, NULL, 'Corporations Code §12224 and §12462');
SELECT policy.offer('worker-coop-ca', 'extraordinary', 'procedure',
  'By the {label: extraordinary assembly}''s procedure, {procedure: extraordinary}, which amends the statutes, a motion is decided by a {method: majority} of {share: 2/3} of the votes cast, with a quorum of {quorum: 1/2} of the members on its roll',
  NULL, NULL, NULL);
SELECT policy.offer('worker-coop-ca', 'propose', 'mandate',
  'The members of {members: every} circle hold {power: propose}, to propose a motion of the circle and close it',
  NULL, NULL, NULL);
SELECT policy.offer('worker-coop-ca', 'discuss', 'mandate',
  'The members of {members: every} circle hold {power: discuss}, to discuss the circle''s motions, write in its channel and draw up its meetings'' agendas',
  NULL, NULL, NULL);
SELECT policy.offer('worker-coop-ca', 'read', 'mandate',
  'The members of {members: every} circle hold {power: read}, to read the records of their {scope: own} circle',
  NULL, NULL, NULL);
SELECT policy.offer('worker-coop-ca', 'admit-member', 'mandate',
  'The {circle: ag} circle holds {power: admit-member}, to admit members, by motion',
  NULL, NULL, NULL);
SELECT policy.offer('worker-coop-ca', 'suspend-member', 'mandate',
  'The {circle: ag} circle holds {power: suspend-member}, to suspend a member or reinstate one, by motion',
  NULL, NULL, NULL);
SELECT policy.offer('worker-coop-ca', 'exclude-member', 'mandate',
  'The {circle: ag} circle holds {power: exclude-member}, to exclude a member, by motion',
  NULL, NULL, NULL);
SELECT policy.offer('worker-coop-ca', 'adopt-policy', 'mandate',
  'The {circle: ag} circle holds {power: adopt-policy}, to adopt policies, the statutes'' among them, by motion',
  NULL, 'extraordinary', 'Corporations Code §12330(b) and §12502(a)');
SELECT policy.offer('worker-coop-ca', 'end-policy', 'mandate',
  'The {circle: ag} circle holds {power: end-policy}, to end policies, by motion',
  NULL, 'extraordinary', 'Corporations Code §12330(b) and §12502(a)');
SELECT policy.offer('worker-coop-ca', 'approve-distribution', 'mandate',
  'The {circle: ag} circle holds {power: approve-distribution}, to approve a year''s distribution, by motion',
  NULL, NULL, NULL);
SELECT policy.offer('worker-coop-ca', 'adopt-document', 'mandate',
  'The {circle: ag} circle holds {power: adopt-document}, to adopt a document''s version, by motion',
  NULL, NULL, NULL);
SELECT policy.offer('worker-coop-ca', 'seat-member', 'mandate',
  'The {circle: ag} circle holds {power: seat-member}, to give and end seats, by motion',
  NULL, 'extraordinary', NULL);
SELECT policy.offer('worker-coop-ca', 'create-circle', 'mandate',
  'The {circle: ag} circle holds {power: create-circle}, to create a circle, by motion',
  NULL, NULL, NULL);
SELECT policy.offer('worker-coop-ca', 'amend-circle', 'mandate',
  'The {circle: ag} circle holds {power: amend-circle}, to change a circle''s name, purpose or procedure, by motion',
  NULL, NULL, NULL);
SELECT policy.offer('worker-coop-ca', 'arrange-features', 'mandate',
  'The {circle: ag} circle holds {power: arrange-features}, to arrange any circle''s features, by motion',
  NULL, NULL, NULL);
SELECT policy.offer('worker-coop-ca', 'install-feats', 'mandate',
  'The {circle: ag} circle holds {power: install-feats}, to install feats in the coop, by motion',
  NULL, NULL, NULL);
SELECT policy.offer('worker-coop-ca', 'erase-own-data', 'mandate',
  'Those the org grants it to hold {power: erase-own-data}, to erase their own personal data once they have left, over the records of its {scope: holder} alone',
  NULL, 'extraordinary', NULL);
SELECT policy.offer('worker-coop-ca', 'keep-profile', 'mandate',
  'Those the org grants it to hold {power: keep-profile}, to keep their own profile and contact details, over the records of its {scope: holder} alone',
  NULL, 'extraordinary', NULL);
SELECT policy.offer('worker-coop-ca', 'keep-devices', 'mandate',
  'Those the org grants it to hold {power: keep-devices}, to enrol and revoke their own devices, over the records of its {scope: holder} alone',
  NULL, 'extraordinary', NULL);
SELECT policy.offer('worker-coop-ca', 'keep-agents', 'mandate',
  'Those the org grants it to hold {power: keep-agents}, to grant, renew and revoke the mandates of the agents they answer for, over the records of its {scope: holder} alone',
  NULL, 'extraordinary', NULL);
SELECT policy.offer('worker-coop-ca', 'upload-file', 'mandate',
  'Those the org grants it to hold {power: upload-file}, to upload a file of the coop''s',
  NULL, 'extraordinary', NULL);
SELECT policy.offer('worker-coop-ca', 'file-record', 'mandate',
  'Those the org grants it to hold {power: file-record}, to file a record of their own, over the records of its {scope: holder} alone',
  NULL, 'extraordinary', NULL);
SELECT policy.offer('worker-coop-ca', 'mark-read', 'mandate',
  'Those the org grants it to hold {power: mark-read}, to mark a text the coop adopted read, over the records of its {scope: holder} alone',
  NULL, 'extraordinary', NULL);
SELECT policy.offer('worker-coop-ca', 'record-import', 'mandate',
  'Those the org grants it to hold {power: record-import}, to record an import of their own, over the records of its {scope: holder} alone',
  NULL, 'extraordinary', NULL);
SELECT policy.offer('worker-coop-ca', 'draw-account', 'mandate',
  'Those the org grants it to hold {power: draw-account}, to draw on their own account within its draw limit, over the records of its {scope: holder} alone',
  NULL, 'extraordinary', NULL);
SELECT policy.offer('worker-coop-ca', 'spread-capital', 'mandate',
  'Those the org grants it to hold {power: spread-capital}, to spread what they owe for their shares over their pay, over the records of its {scope: holder} alone',
  NULL, 'extraordinary', NULL);
SELECT policy.offer('worker-coop-ca', 'mark-attendance', 'mandate',
  'Those the org grants it to hold {power: mark-attendance}, to mark their own attendance at a meeting, over the records of its {scope: holder} alone',
  NULL, 'extraordinary', NULL);
SELECT policy.offer('worker-coop-ca', 'save-report', 'mandate',
  'Those the org grants it to hold {power: save-report}, to save a report of their own, over the records of its {scope: holder} alone',
  NULL, 'extraordinary', NULL);
SELECT policy.offer('worker-coop-ca', 'log-time', 'mandate',
  'Those the org grants it to hold {power: log-time}, to log, correct and submit their own time, over the records of its {scope: holder} alone',
  NULL, 'extraordinary', NULL);
SELECT policy.offer('worker-coop-ca', 'claim-expense', 'mandate',
  'Those the org grants it to hold {power: claim-expense}, to claim their expenses and file their receipts, over the records of its {scope: holder} alone',
  NULL, 'extraordinary', NULL);
SELECT policy.offer('worker-coop-ca', 'apply-membership', 'mandate',
  'Those the org grants it to hold {power: apply-membership}, to apply to join once they have worked a year, which the assembly must rule on, over the records of its {scope: holder} alone',
  NULL, 'extraordinary', NULL);

-- The legal mandates, the powers the law prescribes, each the law's by its
-- article: held by every org of the form from its founding while the law
-- stands, adopted by no motion, each over its holder's own alone.
SELECT policy.enact('worker-coop-ca', 'withdraw-membership', 'person', 'withdraw-membership', 'holder',
  'to withdraw their own membership',
  'Corporations Code §12430(a)');
SELECT policy.enact('worker-coop-ca', 'post-approved', 'person', 'post-approved', 'holder',
  'to post the entry their own withdrawal makes to their own account, until it is settled',
  'Corporations Code §12430(a)');
