-- The worker cooperative in Quebec: a cooperative under Quebec's
-- Cooperatives Act (CQLR, c. C-67.2) whose object is to provide work for
-- its members, its patrons its worker-members, one member one vote; and
-- its default policies, in the SCOP SARL's order: the procedures, the
-- mandates of every circle's members, the assembly's collective mandates and the
-- open mandates, whose grantee the org names. It offers no rule on the surplus, whose reserve and patronage
-- refunds are each coop's by-laws to set until a lawyer has read the
-- Act. It enacts no legal mandate, citing no section. Every default here is cella's practice, worded as the SCOP SARL's
-- are, and cites no section: the building lane has not read the Act
-- closely enough to name one, and none is reviewed by a coop lawyer yet
-- (_corpus/doc/forms.md). Its assembly, the general meeting, is the
-- circle `ag`, as the form's founding makes its root.
INSERT INTO policy.form (id, label, region) VALUES ('worker-coop-qc', 'Worker cooperative', 'Quebec');
SELECT policy.offer('worker-coop-qc', 'consent', 'procedure',
  'By {procedure: consent}, a motion is decided by {method: consent}, with a quorum of {quorum: none}: it passes if no member on its roll objects at its close',
  'A motion passes if no one objects.', NULL, NULL);
SELECT policy.offer('worker-coop-qc', 'majority', 'procedure',
  'By {procedure: majority}, a motion is decided by a {method: majority} of the votes cast, with a quorum of {quorum: none}: it passes with more for than against',
  'A motion passes with more for than against.', NULL, NULL);
SELECT policy.offer('worker-coop-qc', 'two-thirds', 'procedure',
  'By {procedure: two-thirds}, a motion is decided by a {method: majority} of {share: 2/3} of the votes cast, with a quorum of {quorum: none}',
  NULL, NULL, NULL);
SELECT policy.offer('worker-coop-qc', 'election', 'procedure',
  'By {procedure: election}, a person is elected or removed by a {method: majority} of the votes cast, with a quorum of {quorum: none}, by {ballot: secret} ballot',
  NULL, NULL, NULL);
SELECT policy.offer('worker-coop-qc', 'ordinary', 'procedure',
  'By the {label: ordinary assembly}''s procedure, {procedure: ordinary}, a motion is decided by a {method: majority} of the votes cast, with a quorum of {quorum: 1/3} of the members on its roll',
  NULL, NULL, NULL);
SELECT policy.offer('worker-coop-qc', 'extraordinary', 'procedure',
  'By the {label: extraordinary assembly}''s procedure, {procedure: extraordinary}, which amends the statutes, a motion is decided by a {method: majority} of {share: 2/3} of the votes cast, with a quorum of {quorum: 1/2} of the members on its roll',
  NULL, NULL, NULL);
SELECT policy.offer('worker-coop-qc', 'propose', 'mandate',
  'The members of {members: every} circle hold {power: propose}, to propose a motion of the circle and close it',
  NULL, NULL, NULL);
SELECT policy.offer('worker-coop-qc', 'discuss', 'mandate',
  'The members of {members: every} circle hold {power: discuss}, to discuss the circle''s motions, write in its channel and draw up its meetings'' agendas',
  NULL, NULL, NULL);
SELECT policy.offer('worker-coop-qc', 'read', 'mandate',
  'The members of {members: every} circle hold {power: read}, to read the records of their {scope: own} circle',
  NULL, NULL, NULL);
SELECT policy.offer('worker-coop-qc', 'admit-member', 'mandate',
  'The {circle: ag} circle holds {power: admit-member}, to admit members, by motion',
  NULL, NULL, NULL);
SELECT policy.offer('worker-coop-qc', 'suspend-member', 'mandate',
  'The {circle: ag} circle holds {power: suspend-member}, to suspend a member or reinstate one, by motion',
  NULL, NULL, NULL);
SELECT policy.offer('worker-coop-qc', 'exclude-member', 'mandate',
  'The {circle: ag} circle holds {power: exclude-member}, to exclude a member, by motion',
  NULL, NULL, NULL);
SELECT policy.offer('worker-coop-qc', 'adopt-policy', 'mandate',
  'The {circle: ag} circle holds {power: adopt-policy}, to adopt policies, the statutes'' among them, by motion',
  NULL, 'extraordinary', NULL);
SELECT policy.offer('worker-coop-qc', 'end-policy', 'mandate',
  'The {circle: ag} circle holds {power: end-policy}, to end policies, by motion',
  NULL, 'extraordinary', NULL);
SELECT policy.offer('worker-coop-qc', 'approve-distribution', 'mandate',
  'The {circle: ag} circle holds {power: approve-distribution}, to approve a year''s distribution, by motion',
  NULL, NULL, NULL);
SELECT policy.offer('worker-coop-qc', 'adopt-document', 'mandate',
  'The {circle: ag} circle holds {power: adopt-document}, to adopt a document''s version, by motion',
  NULL, NULL, NULL);
SELECT policy.offer('worker-coop-qc', 'seat-member', 'mandate',
  'The {circle: ag} circle holds {power: seat-member}, to give and end seats, by motion',
  NULL, 'extraordinary', NULL);
SELECT policy.offer('worker-coop-qc', 'create-circle', 'mandate',
  'The {circle: ag} circle holds {power: create-circle}, to create a circle, by motion',
  NULL, NULL, NULL);
SELECT policy.offer('worker-coop-qc', 'amend-circle', 'mandate',
  'The {circle: ag} circle holds {power: amend-circle}, to change a circle''s name, purpose or procedure, by motion',
  NULL, NULL, NULL);
SELECT policy.offer('worker-coop-qc', 'arrange-features', 'mandate',
  'The {circle: ag} circle holds {power: arrange-features}, to arrange any circle''s features, by motion',
  NULL, NULL, NULL);
SELECT policy.offer('worker-coop-qc', 'install-feats', 'mandate',
  'The {circle: ag} circle holds {power: install-feats}, to install feats in the coop, by motion',
  NULL, NULL, NULL);
SELECT policy.offer('worker-coop-qc', 'withdraw-membership', 'mandate',
  'Those the org grants it to hold {power: withdraw-membership}, to withdraw their own membership, over the records of its {scope: holder} alone',
  NULL, 'extraordinary', NULL);
SELECT policy.offer('worker-coop-qc', 'erase-own-data', 'mandate',
  'Those the org grants it to hold {power: erase-own-data}, to erase their own personal data once they have left, over the records of its {scope: holder} alone',
  NULL, 'extraordinary', NULL);
SELECT policy.offer('worker-coop-qc', 'keep-profile', 'mandate',
  'Those the org grants it to hold {power: keep-profile}, to keep their own profile and contact details, over the records of its {scope: holder} alone',
  NULL, 'extraordinary', NULL);
SELECT policy.offer('worker-coop-qc', 'keep-devices', 'mandate',
  'Those the org grants it to hold {power: keep-devices}, to enrol and revoke their own devices, over the records of its {scope: holder} alone',
  NULL, 'extraordinary', NULL);
SELECT policy.offer('worker-coop-qc', 'keep-agents', 'mandate',
  'Those the org grants it to hold {power: keep-agents}, to grant, renew and revoke the mandates of the agents they answer for, over the records of its {scope: holder} alone',
  NULL, 'extraordinary', NULL);
SELECT policy.offer('worker-coop-qc', 'upload-file', 'mandate',
  'Those the org grants it to hold {power: upload-file}, to upload a file of the coop''s',
  NULL, 'extraordinary', NULL);
SELECT policy.offer('worker-coop-qc', 'file-record', 'mandate',
  'Those the org grants it to hold {power: file-record}, to file a record of their own, over the records of its {scope: holder} alone',
  NULL, 'extraordinary', NULL);
SELECT policy.offer('worker-coop-qc', 'mark-read', 'mandate',
  'Those the org grants it to hold {power: mark-read}, to mark a text the coop adopted read, over the records of its {scope: holder} alone',
  NULL, 'extraordinary', NULL);
SELECT policy.offer('worker-coop-qc', 'record-import', 'mandate',
  'Those the org grants it to hold {power: record-import}, to record an import of their own, over the records of its {scope: holder} alone',
  NULL, 'extraordinary', NULL);
SELECT policy.offer('worker-coop-qc', 'draw-account', 'mandate',
  'Those the org grants it to hold {power: draw-account}, to draw on their own account within its draw limit, over the records of its {scope: holder} alone',
  NULL, 'extraordinary', NULL);
SELECT policy.offer('worker-coop-qc', 'spread-capital', 'mandate',
  'Those the org grants it to hold {power: spread-capital}, to spread what they owe for their shares over their pay, over the records of its {scope: holder} alone',
  NULL, 'extraordinary', NULL);
SELECT policy.offer('worker-coop-qc', 'mark-attendance', 'mandate',
  'Those the org grants it to hold {power: mark-attendance}, to mark their own attendance at a meeting, over the records of its {scope: holder} alone',
  NULL, 'extraordinary', NULL);
SELECT policy.offer('worker-coop-qc', 'save-report', 'mandate',
  'Those the org grants it to hold {power: save-report}, to save a report of their own, over the records of its {scope: holder} alone',
  NULL, 'extraordinary', NULL);
SELECT policy.offer('worker-coop-qc', 'log-time', 'mandate',
  'Those the org grants it to hold {power: log-time}, to log, correct and submit their own time, over the records of its {scope: holder} alone',
  NULL, 'extraordinary', NULL);
SELECT policy.offer('worker-coop-qc', 'claim-expense', 'mandate',
  'Those the org grants it to hold {power: claim-expense}, to claim their expenses and file their receipts, over the records of its {scope: holder} alone',
  NULL, 'extraordinary', NULL);
SELECT policy.offer('worker-coop-qc', 'apply-membership', 'mandate',
  'Those the org grants it to hold {power: apply-membership}, to apply to join once they have worked a year, which the assembly must rule on, over the records of its {scope: holder} alone',
  NULL, 'extraordinary', NULL);
