CREATE SCHEMA expense_invoice_project_timesheet;

-- When a project is watched, from a day on: once its billable time has
-- spent `burn` percent of its budget, or once what it invoiced keeps less
-- than `margin` percent after its costs. A parameter, seeded with the
-- coop's figures; a threshold per project is not built.
CREATE TABLE expense_invoice_project_timesheet.threshold (
  circle text NOT NULL DEFAULT circle.assembly() REFERENCES circle.circle,
  since date PRIMARY KEY,
  burn numeric NOT NULL CHECK (burn > 0),
  margin numeric NOT NULL CHECK (margin < 100)
);
COMMENT ON TABLE expense_invoice_project_timesheet.threshold IS 'record: when a project is watched, from a day on';

GRANT USAGE ON SCHEMA expense_invoice_project_timesheet TO cella_app, cella_guards;
GRANT SELECT ON expense_invoice_project_timesheet.threshold TO cella_app, cella_guards;
