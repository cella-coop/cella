export interface Place {
  project: string
  title: string
  milestone: number | null
  phase: string | null
}

// Where a task is filed, and where it may be: each live project and its
// milestones.
export interface Filed {
  place: Place | null
  options: { value: string; label: string }[]
}

// A task of a project, as the project's page lists it: one its reader
// cannot read is Restricted, its id, title, status, priority and due day
// null, its milestone the filing's own.
export interface Listed {
  id: string | null
  title: string | null
  status: string | null
  priority: string | null
  due: string | null
  phase: string | null
}

// A project's tasks, and the milestones a new one may be filed under.
export interface Tasks {
  tasks: Listed[]
  milestones: { value: string; label: string }[]
  archived: boolean
}
