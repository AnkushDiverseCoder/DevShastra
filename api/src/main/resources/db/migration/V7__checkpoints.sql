-- Portal Phase 4: level checkpoints and the hard gate.
-- A checkpoint is synced with its level (TrackSync). Its items hold the answers, so they are served only
-- through a stripped view; grading happens on the server.

create table track_checkpoint (
    track_slug varchar(80)  not null,
    level      varchar(16)  not null,
    title      varchar(200) not null,
    summary    varchar(600) not null default '',
    minutes    int          not null check (minutes between 1 and 240),
    items      jsonb        not null,
    primary key (track_slug, level),
    foreign key (track_slug, level) references track_level (track_slug, level) on delete cascade
);

-- One row per graded checkpoint try. skipped = taken while the level was still locked (testing out).
create table checkpoint_result (
    id         bigint generated always as identity primary key,
    learner_id uuid         not null references learner (id) on delete cascade,
    track_slug varchar(80)  not null,
    level      varchar(16)  not null,
    correct    int          not null,
    total      int          not null,
    score      int          not null check (score between 0 and 100),
    passed     boolean      not null,
    skipped    boolean      not null default false,
    answers    jsonb        not null,
    time_ms    int          check (time_ms between 0 and 86400000),
    created_at timestamptz  not null default now()
);
create index checkpoint_result_learner_idx on checkpoint_result (learner_id, track_slug, level, created_at desc);
