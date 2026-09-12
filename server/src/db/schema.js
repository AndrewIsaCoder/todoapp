/**
 * Schema bazei de date.
 *
 * Este ținută în cod, nu într-un fișier `.sql`, pentru că în mediile serverless
 * fișierele necitite prin `import` pot lipsi din pachetul funcției.
 */
export const SCHEMA = `
CREATE TABLE IF NOT EXISTS users (
  id            TEXT PRIMARY KEY,
  email         TEXT NOT NULL UNIQUE,
  name          TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  avatar_hue    INTEGER NOT NULL DEFAULT 0,
  created_at    TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS sessions (
  id            TEXT PRIMARY KEY,
  user_id       TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  refresh_hash  TEXT NOT NULL,
  user_agent    TEXT,
  created_at    TEXT NOT NULL,
  expires_at    TEXT NOT NULL,
  revoked_at    TEXT
);
CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);

CREATE TABLE IF NOT EXISTS projects (
  id          TEXT PRIMARY KEY,
  name        TEXT NOT NULL,
  color       TEXT NOT NULL DEFAULT 'slate',
  owner_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  position    REAL NOT NULL DEFAULT 0,
  archived_at TEXT,
  created_at  TEXT NOT NULL,
  updated_at  TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_projects_owner ON projects(owner_id);

-- Rolurile: owner (control total), editor (poate modifica taskuri), viewer (doar citire)
CREATE TABLE IF NOT EXISTS project_members (
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role       TEXT NOT NULL CHECK (role IN ('owner', 'editor', 'viewer')),
  created_at TEXT NOT NULL,
  PRIMARY KEY (project_id, user_id)
);
CREATE INDEX IF NOT EXISTS idx_members_user ON project_members(user_id);

CREATE TABLE IF NOT EXISTS tasks (
  id           TEXT PRIMARY KEY,
  project_id   TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  title        TEXT NOT NULL,
  notes        TEXT NOT NULL DEFAULT '',
  priority     TEXT NOT NULL DEFAULT 'Medium' CHECK (priority IN ('High', 'Medium', 'Low')),
  completed    INTEGER NOT NULL DEFAULT 0 CHECK (completed IN (0, 1)),
  due_date     TEXT,
  assignee_id  TEXT REFERENCES users(id) ON DELETE SET NULL,
  position     REAL NOT NULL,
  created_by   TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  completed_at TEXT,
  created_at   TEXT NOT NULL,
  updated_at   TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_tasks_project ON tasks(project_id, position);
CREATE INDEX IF NOT EXISTS idx_tasks_assignee ON tasks(assignee_id);

CREATE TABLE IF NOT EXISTS labels (
  id         TEXT PRIMARY KEY,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  name       TEXT NOT NULL,
  color      TEXT NOT NULL DEFAULT 'slate',
  created_at TEXT NOT NULL,
  UNIQUE (project_id, name)
);

CREATE TABLE IF NOT EXISTS task_labels (
  task_id  TEXT NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
  label_id TEXT NOT NULL REFERENCES labels(id) ON DELETE CASCADE,
  PRIMARY KEY (task_id, label_id)
);

CREATE TABLE IF NOT EXISTS comments (
  id         TEXT PRIMARY KEY,
  task_id    TEXT NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
  user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  body       TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_comments_task ON comments(task_id, created_at);

CREATE TABLE IF NOT EXISTS activity (
  id         TEXT PRIMARY KEY,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  task_id    TEXT REFERENCES tasks(id) ON DELETE CASCADE,
  actor_id   TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type       TEXT NOT NULL,
  payload    TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_activity_project ON activity(project_id, created_at DESC);
`

/**
 * Tabele adăugate după prima versiune.
 *
 * Sunt ținute separat doar pentru lizibilitate: `initDb` le aplică imediat după
 * `SCHEMA`, tot cu `IF NOT EXISTS`.
 */
export const SCHEMA_EXTRA = `
-- Pașii dintr-o sarcină (bifele din panoul de detalii).
CREATE TABLE IF NOT EXISTS subtasks (
  id         TEXT PRIMARY KEY,
  task_id    TEXT NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
  title      TEXT NOT NULL,
  done       INTEGER NOT NULL DEFAULT 0 CHECK (done IN (0, 1)),
  position   REAL NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_subtasks_task ON subtasks(task_id, position);

-- Sesiunile de lucru cronometrate: pomodoro, cronometru pe sarcină, timp adăugat manual.
CREATE TABLE IF NOT EXISTS time_entries (
  id         TEXT PRIMARY KEY,
  user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  task_id    TEXT REFERENCES tasks(id) ON DELETE SET NULL,
  project_id TEXT REFERENCES projects(id) ON DELETE SET NULL,
  mode       TEXT NOT NULL DEFAULT 'focus' CHECK (mode IN ('focus', 'break', 'manual')),
  seconds    INTEGER NOT NULL DEFAULT 0,
  note       TEXT NOT NULL DEFAULT '',
  started_at TEXT NOT NULL,
  ended_at   TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_time_user ON time_entries(user_id, ended_at DESC);
CREATE INDEX IF NOT EXISTS idx_time_task ON time_entries(task_id);

-- Unde își petrec utilizatorii timpul în aplicație, pe zile (UTC).
-- „visits” numără intrările pe pagină, „minutes” semnalele de prezență trimise cât fila e vizibilă.
CREATE TABLE IF NOT EXISTS page_activity (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  day     TEXT NOT NULL,
  page    TEXT NOT NULL,
  visits  INTEGER NOT NULL DEFAULT 0,
  minutes INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id, day, page)
);
CREATE INDEX IF NOT EXISTS idx_page_activity_day ON page_activity(day);
`

/**
 * Coloane apărute după ce baza a fost deja creată undeva.
 *
 * SQLite nu are `ADD COLUMN IF NOT EXISTS`, așa că `initDb` citește întâi
 * `PRAGMA table_info` și adaugă doar ce lipsește. Valorile implicite trebuie să
 * fie constante — altfel SQLite refuză instrucțiunea.
 */
export const COLUMNS = [
  // Profil
  { table: 'users', column: 'bio', definition: "TEXT NOT NULL DEFAULT ''" },
  { table: 'users', column: 'role_title', definition: "TEXT NOT NULL DEFAULT ''" },
  { table: 'users', column: 'timezone', definition: "TEXT NOT NULL DEFAULT ''" },
  { table: 'users', column: 'preferences', definition: "TEXT NOT NULL DEFAULT '{}'" },
  { table: 'users', column: 'onboarded_at', definition: 'TEXT' },

  // Administrare și prezență
  { table: 'users', column: 'is_admin', definition: 'INTEGER NOT NULL DEFAULT 0' },
  { table: 'users', column: 'last_seen_at', definition: 'TEXT' },
  { table: 'users', column: 'last_page', definition: "TEXT NOT NULL DEFAULT ''" },

  // Timp și pași pe sarcină
  { table: 'tasks', column: 'estimate_minutes', definition: 'INTEGER' },
  { table: 'tasks', column: 'tracked_seconds', definition: 'INTEGER NOT NULL DEFAULT 0' },
  { table: 'tasks', column: 'timer_started_at', definition: 'TEXT' },
  { table: 'tasks', column: 'timer_user_id', definition: 'TEXT' }
]
