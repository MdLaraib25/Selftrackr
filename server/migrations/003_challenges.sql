-- Challenges Feature Schema Migration
-- Time-boxed challenges, days, tasks, participants, and check-ins

CREATE TABLE challenges (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organizer_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  duration_days INTEGER NOT NULL CHECK (duration_days BETWEEN 1 AND 100),
  start_date DATE NOT NULL,
  visibility TEXT NOT NULL DEFAULT 'public' CHECK (visibility IN ('public', 'private')),
  join_code TEXT NOT NULL UNIQUE,
  notes_visibility TEXT NOT NULL DEFAULT 'private' CHECK (notes_visibility IN ('private', 'everyone')),
  max_participants INTEGER NOT NULL DEFAULT 500 CHECK (max_participants BETWEEN 1 AND 10000),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'closed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX challenges_organizer_id_idx ON challenges (organizer_id);
CREATE INDEX challenges_visibility_status_created_idx ON challenges (visibility, status, created_at DESC);
CREATE INDEX challenges_join_code_lower_idx ON challenges (LOWER(join_code));

CREATE TABLE challenge_days (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  challenge_id UUID NOT NULL REFERENCES challenges(id) ON DELETE CASCADE,
  day_number INTEGER NOT NULL CHECK (day_number BETWEEN 1 AND 100),
  title TEXT NOT NULL DEFAULT '',
  announcement TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (challenge_id, day_number)
);

CREATE INDEX challenge_days_challenge_id_idx ON challenge_days (challenge_id, day_number);

CREATE TABLE challenge_tasks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  day_id UUID NOT NULL REFERENCES challenge_days(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  link_url TEXT,
  link_label TEXT,
  est_minutes INTEGER CHECK (est_minutes IS NULL OR est_minutes BETWEEN 1 AND 1440),
  order_index INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX challenge_tasks_day_id_idx ON challenge_tasks (day_id, order_index, created_at);

CREATE TABLE challenge_participants (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  challenge_id UUID NOT NULL REFERENCES challenges(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  joined_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  left_at TIMESTAMPTZ,
  UNIQUE (challenge_id, user_id)
);

CREATE INDEX challenge_participants_challenge_id_idx ON challenge_participants (challenge_id);
CREATE INDEX challenge_participants_user_id_idx ON challenge_participants (user_id);

CREATE TABLE challenge_checkins (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  task_id UUID NOT NULL REFERENCES challenge_tasks(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'done', 'partial', 'not_done')),
  partial_pct SMALLINT NOT NULL DEFAULT 0 CHECK (partial_pct BETWEEN 0 AND 100),
  note TEXT NOT NULL DEFAULT '',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (task_id, user_id),
  CHECK (
    (status = 'done' AND partial_pct = 100)
    OR (status = 'partial' AND partial_pct BETWEEN 1 AND 99)
    OR (status IN ('pending', 'not_done') AND partial_pct = 0)
  )
);

CREATE INDEX challenge_checkins_task_id_idx ON challenge_checkins (task_id);
CREATE INDEX challenge_checkins_user_id_idx ON challenge_checkins (user_id);
