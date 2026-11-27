-- The co-operative society in Great Britain: a society registered by the
-- FCA as a bona fide co-operative under the Co-operative and Community
-- Benefit Societies Act 2014, and its default policies, in the SCOP
-- SARL's order: the procedures, the mandates of every circle's members,
-- the general meeting's collective mandates, the rights, and the law's
-- cap on a member's withdrawable shares. Each names the law it states, by
-- its section, and by the numbered matter of section 14 its rules must
-- provide for, or none where it is cella's practice, worded as the SCOP
-- SARL's are. Every source is the building lane's reading of the 2014 Act
-- and the UK GDPR, not settled law: none is reviewed by a coop lawyer yet
-- (_corpus/doc/forms.md). Its general meeting is the circle `ag`, as the
-- form's founding makes its root.
INSERT INTO policy.form (id, label, region) VALUES ('society-gb', 'Co-operative society', 'Great Britain');
SELECT policy.offer('society-gb', 'consent', 'procedure',
  'By {procedure: consent}, a motion is decided by {method: consent}, with a quorum of {quorum: none}: it passes if no member on its roll objects at its close',
  'A motion passes if no one objects.', NULL, NULL);
SELECT policy.offer('society-gb', 'majority', 'procedure',
  'By {procedure: majority}, a motion is decided by a {method: majority} of the votes cast, with a quorum of {quorum: none}: it passes with more for than against',
  'A motion passes with more for than against.', NULL, NULL);
SELECT policy.offer('society-gb', 'two-thirds', 'procedure',
  'By {procedure: two-thirds}, a motion is decided by a {method: majority} of {share: 2/3} of the votes cast, with a quorum of {quorum: none}',
  NULL, NULL, NULL);
SELECT policy.offer('society-gb', 'election', 'procedure',
  'By {procedure: election}, a person is elected or removed by a {method: majority} of the votes cast, with a quorum of {quorum: none}, by {ballot: secret} ballot',
  NULL, NULL, NULL);
SELECT policy.offer('society-gb', 'ordinary', 'procedure',
  'By the {label: general meeting}''s procedure, {procedure: ordinary}, a motion is decided by a {method: majority} of the votes cast, with a quorum of {quorum: 1/2} of the members on its roll',
  NULL, NULL, 'CCBS Act 2014 s. 14, matter 5');
SELECT policy.offer('society-gb', 'extraordinary', 'procedure',
  'By the {label: general meeting that amends the rules}''s procedure, {procedure: extraordinary}, which amends the rules, a motion is decided by a {method: majority} of {share: 2/3} of the votes cast, with a quorum of {quorum: 1/2} of the members on its roll',
  NULL, NULL, 'CCBS Act 2014 s. 14, matter 5, and s. 16');
SELECT policy.offer('society-gb', 'propose', 'mandate',
  'The members of {members: every} circle hold {power: propose}, to propose a motion of the circle and close it',
  NULL, NULL, NULL);
SELECT policy.offer('society-gb', 'discuss', 'mandate',
  'The members of {members: every} circle hold {power: discuss}, to discuss the circle''s motions, write in its channel and draw up its meetings'' agendas',
  NULL, NULL, NULL);
SELECT policy.offer('society-gb', 'read', 'mandate',
  'The members of {members: every} circle hold {power: read}, to read the records of their {scope: own} circle',
  NULL, NULL, NULL);
SELECT policy.offer('society-gb', 'admit-member', 'mandate',
  'The {circle: ag} circle holds {power: admit-member}, to admit members, by motion',
  NULL, NULL, NULL);
SELECT policy.offer('society-gb', 'suspend-member', 'mandate',
  'The {circle: ag} circle holds {power: suspend-member}, to suspend a member or reinstate one, by motion',
  NULL, NULL, NULL);
SELECT policy.offer('society-gb', 'exclude-member', 'mandate',
  'The {circle: ag} circle holds {power: exclude-member}, to exclude a member, by motion',
  NULL, NULL, NULL);
SELECT policy.offer('society-gb', 'adopt-policy', 'mandate',
  'The {circle: ag} circle holds {power: adopt-policy}, to adopt policies, the society''s rules among them, by motion',
  NULL, 'extraordinary', 'CCBS Act 2014 s. 14, matter 5, and s. 16');
SELECT policy.offer('society-gb', 'end-policy', 'mandate',
  'The {circle: ag} circle holds {power: end-policy}, to end policies, by motion',
  NULL, 'extraordinary', 'CCBS Act 2014 s. 14, matter 5, and s. 16');
SELECT policy.offer('society-gb', 'approve-distribution', 'mandate',
  'The {circle: ag} circle holds {power: approve-distribution}, to approve a year''s distribution, by motion',
  NULL, NULL, 'CCBS Act 2014 s. 14, matter 12');
SELECT policy.offer('society-gb', 'adopt-document', 'mandate',
  'The {circle: ag} circle holds {power: adopt-document}, to adopt a document''s version, by motion',
  NULL, NULL, NULL);
SELECT policy.offer('society-gb', 'seat-member', 'mandate',
  'The {circle: ag} circle holds {power: seat-member}, to give and end seats, by motion',
  NULL, 'extraordinary', NULL);
SELECT policy.offer('society-gb', 'create-circle', 'mandate',
  'The {circle: ag} circle holds {power: create-circle}, to create a circle, by motion',
  NULL, NULL, NULL);
SELECT policy.offer('society-gb', 'amend-circle', 'mandate',
  'The {circle: ag} circle holds {power: amend-circle}, to change a circle''s name, purpose or procedure, by motion',
  NULL, NULL, NULL);
SELECT policy.offer('society-gb', 'arrange-features', 'mandate',
  'The {circle: ag} circle holds {power: arrange-features}, to arrange any circle''s features, by motion',
  NULL, NULL, NULL);
SELECT policy.offer('society-gb', 'install-feats', 'mandate',
  'The {circle: ag} circle holds {power: install-feats}, to install feats in the coop, by motion',
  NULL, NULL, NULL);
SELECT policy.offer('society-gb', 'withdraw-membership', 'right',
  'Every {right: person} holds {power: withdraw-membership}, to withdraw their own membership',
  NULL, 'extraordinary', 'CCBS Act 2014 s. 14, matter 11');
SELECT policy.offer('society-gb', 'erase-own-data', 'right',
  'Every {right: person} holds {power: erase-own-data}, to erase their own personal data once they have left',
  NULL, 'extraordinary', 'UK GDPR art. 17');
SELECT policy.offer('society-gb', 'keep-profile', 'right',
  'Every {right: person} holds {power: keep-profile}, to keep their own profile and contact details',
  NULL, 'extraordinary', 'UK GDPR art. 16');
SELECT policy.offer('society-gb', 'keep-devices', 'right',
  'Every {right: person} holds {power: keep-devices}, to enrol and revoke their own devices',
  NULL, 'extraordinary', NULL);
SELECT policy.offer('society-gb', 'keep-agents', 'right',
  'Every {right: person} holds {power: keep-agents}, to grant, renew and revoke the mandates of the agents they answer for',
  NULL, 'extraordinary', NULL);
SELECT policy.offer('society-gb', 'upload-file', 'right',
  'Every {right: person} holds {power: upload-file}, to upload a file of the coop''s',
  NULL, 'extraordinary', NULL);
SELECT policy.offer('society-gb', 'accept-invitation', 'right',
  'Every {right: person} holds {power: accept-invitation}, to take up their invitation to join',
  NULL, 'extraordinary', NULL);
SELECT policy.offer('society-gb', 'file-record', 'right',
  'Every {right: person} holds {power: file-record}, to file a record of their own',
  NULL, 'extraordinary', NULL);
SELECT policy.offer('society-gb', 'mark-read', 'right',
  'Every {right: person} holds {power: mark-read}, to mark a text the coop adopted read',
  NULL, 'extraordinary', NULL);
SELECT policy.offer('society-gb', 'record-import', 'right',
  'Every {right: person} holds {power: record-import}, to record an import of their own',
  NULL, 'extraordinary', NULL);
SELECT policy.offer('society-gb', 'draw-account', 'right',
  'Every {right: member} holds {power: draw-account}, to draw on their own account within its draw limit',
  NULL, 'extraordinary', NULL);
SELECT policy.offer('society-gb', 'spread-capital', 'right',
  'Every {right: member} holds {power: spread-capital}, to spread what they owe for their shares over their pay',
  NULL, 'extraordinary', NULL);
SELECT policy.offer('society-gb', 'mark-attendance', 'right',
  'Every {right: member} holds {power: mark-attendance}, to mark their own attendance at a meeting',
  NULL, 'extraordinary', NULL);
SELECT policy.offer('society-gb', 'save-report', 'right',
  'Every {right: member} holds {power: save-report}, to save a report of their own',
  NULL, 'extraordinary', NULL);
SELECT policy.offer('society-gb', 'log-time', 'right',
  'Every {right: employee} holds {power: log-time}, to log, correct and submit their own time',
  NULL, 'extraordinary', NULL);
SELECT policy.offer('society-gb', 'claim-expense', 'right',
  'Every {right: employee} holds {power: claim-expense}, to claim their expenses and file their receipts',
  NULL, 'extraordinary', NULL);
SELECT policy.offer('society-gb', 'apply-membership', 'right',
  'Every {right: employee} holds {power: apply-membership}, to apply to join once they have worked a year, which the assembly must rule on',
  NULL, 'extraordinary', NULL);
SELECT policy.offer('society-gb', 'share-cap', 'rule',
  'A member holds at most {share_cap: 100 000 GBP | less is stricter} of the society''s withdrawable shares',
  'No member holds more than £100,000 of withdrawable shares.', NULL, 'CCBS Act 2014 s. 24 and s. 14, matter 7');
