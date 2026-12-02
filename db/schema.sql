-- Schéma de l'espace familles (PostgreSQL 15+ : Neon, ou tout autre Postgres).
-- Peut être rejoué sans risque : rien n'est effacé. Appliqué par `npm run db:setup`.

create table if not exists users (
  id uuid primary key default gen_random_uuid(),
  email text not null unique check (email = lower(email)),
  password_hash text not null,
  name text not null,
  role text not null default 'family' check (role in ('family', 'admin')),
  created_at timestamptz not null default now()
);

create table if not exists sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users (id) on delete cascade,
  token_hash text not null unique,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);
create index if not exists sessions_user on sessions (user_id);
create index if not exists sessions_expires on sessions (expires_at);

-- Un dossier = une personne accompagnée. Supprimer un dossier supprime tout ce qu'il contient.
create table if not exists dossiers (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) <= 120),
  created_at timestamptz not null default now()
);

-- Rattache un proche à un dossier. Sans cette ligne, aucun accès au dossier.
create table if not exists memberships (
  dossier_id uuid not null references dossiers (id) on delete cascade,
  user_id uuid not null references users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (dossier_id, user_id)
);
create index if not exists memberships_user on memberships (user_id);

-- Lien d'invitation à usage unique. Seul le hash du jeton est stocké.
create table if not exists invitations (
  id uuid primary key default gen_random_uuid(),
  dossier_id uuid not null references dossiers (id) on delete cascade,
  label text not null check (char_length(label) <= 120),
  token_hash text not null unique,
  expires_at timestamptz not null,
  used_at timestamptz,
  used_by uuid references users (id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists invitations_dossier on invitations (dossier_id);

-- Publications du carnet de sourires.
create table if not exists posts (
  id uuid primary key default gen_random_uuid(),
  dossier_id uuid not null references dossiers (id) on delete cascade,
  author_id uuid references users (id) on delete set null,
  author_name text not null,
  author_role text not null check (author_role in ('family', 'admin')),
  kind text not null check (kind in ('visite', 'message')),
  text text not null default '' check (char_length(text) <= 4000),
  visit_date timestamptz,
  photo_ids uuid[] not null default '{}',
  created_at timestamptz not null default now()
);
create index if not exists posts_dossier on posts (dossier_id, created_at desc);

create table if not exists messages (
  id uuid primary key default gen_random_uuid(),
  dossier_id uuid not null references dossiers (id) on delete cascade,
  author_id uuid references users (id) on delete set null,
  author_name text not null,
  author_role text not null check (author_role in ('family', 'admin')),
  text text not null check (char_length(text) <= 4000),
  created_at timestamptz not null default now()
);
create index if not exists messages_dossier on messages (dossier_id, created_at desc);

create table if not exists appointments (
  id uuid primary key default gen_random_uuid(),
  dossier_id uuid not null references dossiers (id) on delete cascade,
  starts_at timestamptz not null,
  duration_minutes integer not null check (duration_minutes between 15 and 720),
  note text not null default '' check (char_length(note) <= 500),
  created_at timestamptz not null default now()
);
create index if not exists appointments_dossier on appointments (dossier_id, starts_at);

-- Dernière lecture de la messagerie et dernière ouverture de la cloche, par personne et par dossier.
create table if not exists read_states (
  dossier_id uuid not null references dossiers (id) on delete cascade,
  user_id uuid not null references users (id) on delete cascade,
  messages_read_at timestamptz,
  seen_at timestamptz,
  primary key (dossier_id, user_id)
);

-- Réinitialisation du mot de passe : usage unique, 1 h, seul le hash du jeton est stocké.
create table if not exists password_resets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users (id) on delete cascade,
  token_hash text not null unique,
  expires_at timestamptz not null,
  used_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists password_resets_user on password_resets (user_id);

-- Photos et documents, servis uniquement aux membres du dossier.
create table if not exists files (
  id uuid primary key default gen_random_uuid(),
  dossier_id uuid not null references dossiers (id) on delete cascade,
  uploaded_by uuid references users (id) on delete set null,
  kind text not null check (kind in ('photo', 'document')),
  content_type text not null,
  title text,
  category text,
  size integer not null,
  data bytea not null,
  created_at timestamptz not null default now()
);
create index if not exists files_dossier on files (dossier_id, kind, created_at desc);

-- Visites du site public : des totaux par jour, sans cookie, sans adresse IP, sans personne identifiée.
create table if not exists visit_counts (
  day date not null,
  path text not null check (char_length(path) <= 80),
  source text not null check (char_length(source) <= 20),
  views integer not null default 0,
  arrivals integer not null default 0,
  primary key (day, path, source)
);

-- Visiteurs différents : seulement les personnes qui ont accepté le cookie sdcj_visite (hash, jamais le cookie).
create table if not exists visit_visitors (
  day date not null,
  visitor_hash text not null,
  primary key (day, visitor_hash)
);
create index if not exists visit_visitors_hash on visit_visitors (visitor_hash);

-- Preuve de l'accord : version du bandeau et date. Effacée si la personne change d'avis.
create table if not exists cookie_consents (
  visitor_hash text primary key,
  version text not null,
  accepted_at timestamptz not null default now()
);
