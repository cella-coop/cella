// Expense's jurisdiction data (architecture/locales.md, "Jurisdictions in the
// feats"): the categories an expense may be charged to, each an expense
// account of the jurisdiction's chart. A claim's form offers them, its
// listing and page name each by its label, and `capture` refuses a code
// outside them, all read from the data the build wrote.

// A category: the account's code in the chart, and its label.
export type Category = {
  code: string
  label: string
}

// A jurisdiction's data: its categories, in the order the form offers
// them, its first the form's default.
export type ExpenseJurisdiction = {
  categories: Category[]
}
