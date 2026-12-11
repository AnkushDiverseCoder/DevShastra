-- Learner accounts and learning data. Content is referenced by key strings (lesson "track/level/slug",
-- practice item id), never by foreign key, so content re-syncs never delete progress.
-- Deleting a learner deletes every row below (on delete cascade).

create table learner (
    id           uuid         primary key,
    display_name varchar(80)  not null,
    created_at   timestamptz  not null default now(),
    last_seen_at timestamptz  not null default now()
);

-- How a learner signs in. Google: subject = the "sub" claim. Passkey: subject = the WebAuthn user entity name.
-- No email address is stored.
create table learner_identity (
    provider   varchar(16)  not null check (provider in ('google', 'passkey')),
    subject    varchar(255) not null,
    learner_id uuid         not null references learner (id) on delete cascade,
    created_at timestamptz  not null default now(),
    primary key (provider, subject)
);
create index learner_identity_learner_idx on learner_identity (learner_id);

create table lesson_progress (
    learner_id uuid         not null references learner (id) on delete cascade,
    lesson_key varchar(250) not null,
    status     varchar(16)  not null check (status in ('in_progress', 'completed')),
    updated_at timestamptz  not null default now(),
    primary key (learner_id, lesson_key)
);

create table bookmark (
    learner_id uuid         not null references learner (id) on delete cascade,
    lesson_key varchar(250) not null,
    created_at timestamptz  not null default now(),
    primary key (learner_id, lesson_key)
);

create table lesson_note (
    learner_id uuid         not null references learner (id) on delete cascade,
    lesson_key varchar(250) not null,
    body       text         not null check (char_length(body) between 1 and 5000),
    updated_at timestamptz  not null default now(),
    primary key (learner_id, lesson_key)
);

create table attempt (
    id         bigint generated always as identity primary key,
    learner_id uuid         not null references learner (id) on delete cascade,
    item_key   varchar(120) not null,
    correct    boolean      not null,
    answer     jsonb        not null,
    time_ms    int          check (time_ms between 0 and 86400000),
    created_at timestamptz  not null default now()
);
create index attempt_learner_time_idx on attempt (learner_id, created_at desc);
create index attempt_learner_item_idx on attempt (learner_id, item_key);

-- One row per item a learner has got wrong. A new wrong answer reopens it; a right one records last_right_at.
create table mistake (
    learner_id     uuid         not null references learner (id) on delete cascade,
    item_key       varchar(120) not null,
    topic          varchar(80)  not null,
    wrong_count    int          not null default 1,
    first_wrong_at timestamptz  not null default now(),
    last_wrong_at  timestamptz  not null default now(),
    last_right_at  timestamptz,
    note           text         not null default '' check (char_length(note) <= 2000),
    resolved_at    timestamptz,
    primary key (learner_id, item_key)
);
create index mistake_open_idx on mistake (learner_id, last_wrong_at desc) where resolved_at is null;
