-- Caribbean Guard reports. Plain Postgres, no provider features.
--
-- TWO LAYERS, ON PURPOSE
--   raw_reports  what arrived, word for word, never edited by the app
--   events       what we understood from it, in the current model
-- Old patrol reports, emails and spreadsheets all enter through raw_reports.
-- When the model or a mapping improves, events are rebuilt from the same raw
-- rows, so nothing has to be typed again. Anything that does not fit a column
-- yet goes to `extra`. Word lists live in web/report-vocab.js, not here: only
-- values the totals depend on have a CHECK.

create table members (
  id            bigint generated always as identity primary key,
  name          text not null unique,
  initials      text not null,
  role          text not null default 'guard' check (role in ('guard','core')),
  code_hash     text not null unique,
  active        boolean not null default true,
  session_epoch integer not null default 1,   -- raise it to sign out every phone
  created_at    timestamptz not null default now()
);

create table raw_reports (
  id          bigint generated always as identity primary key,
  source      text not null,                  -- 'form', 'patrol-2026', 'email', 'sample'
  source_ref  text not null,                  -- the sender's own id, so a resend is not a second report
  payload     jsonb not null,
  member_id   bigint references members,
  received_at timestamptz not null default now(),
  unique (source, source_ref)
);
create index raw_reports_member on raw_reports (member_id);

create table events (
  id           bigint generated always as identity primary key,
  raw_id       bigint not null references raw_reports on delete cascade,
  seq          integer not null default 0,    -- one patrol report can hold many events
  kind         text not null check (kind in ('prevention','incident','rescue')),
  severity     text check (severity in ('minor','serious')),
  occurred_at  timestamptz not null,
  time_precision text not null default 'minute' check (time_precision in ('minute','day','month')),
  station      text,                          -- number in docs/data/station-registry.csv
  beach        text,
  lat          double precision,
  lon          double precision,
  helpers      text[] not null default '{}',
  equipment    text not null default 'unknown' check (equipment in ('yes','no','unknown')),
  people       integer check (people between 1 and 9999),
  quantity     integer not null default 1 check (quantity between 1 and 9999),  -- a tally such as "14 prevenciones"
  cause        text,
  note         text,
  extra        jsonb not null default '{}',
  status       text not null default 'pending' check (status in ('pending','counted','discarded')),
  member_id    bigint references members,     -- the guard who reported it, if any
  reviewed_by  bigint references members,
  reviewed_at  timestamptz,
  created_at   timestamptz not null default now(),
  unique (raw_id, seq)
);
create index events_when on events (occurred_at desc) where status <> 'discarded';
create index events_member on events (member_id);
create index events_reviewer on events (reviewed_by);

-- Hours on the beach. Without them a busy beach always looks like a dangerous one.
create table shifts (
  id         bigint generated always as identity primary key,
  raw_id     bigint not null references raw_reports on delete cascade,
  seq        integer not null default 0,
  started_at timestamptz not null,
  ended_at   timestamptz not null check (ended_at > started_at),
  station    text,
  beach      text,
  guards     integer not null default 1 check (guards between 1 and 99),
  extra      jsonb not null default '{}',
  unique (raw_id, seq)
);

create table event_log (
  id        bigint generated always as identity primary key,
  event_id  bigint not null references events on delete cascade,
  member_id bigint references members,
  action    text not null,
  before    jsonb not null,
  at        timestamptz not null default now()
);
create index event_log_event on event_log (event_id);
create index event_log_member on event_log (member_id);

-- Wrong codes and report floods. `bucket` is a keyed hash, never a plain address.
create table attempts (
  id     bigint generated always as identity primary key,
  bucket text not null,
  at     timestamptz not null default now()
);
create index attempts_bucket on attempts (bucket, at);

-- Some hosts publish every table through a web API. Row security with no policy
-- closes that door; the app connects as the owner and is not affected.
alter table members     enable row level security;
alter table raw_reports enable row level security;
alter table events      enable row level security;
alter table shifts      enable row level security;
alter table event_log   enable row level security;
alter table attempts    enable row level security;
