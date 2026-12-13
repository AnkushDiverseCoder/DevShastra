-- Portal Phase 5: timed mock tests and the speed engine.
-- mock_test and speed_target are synced from content/ (TrackSync) and replaced on every start. Mock items hold
-- their answers, so they are served only through a stripped view; grading happens on the server.

create table mock_test (
    slug       varchar(120) primary key,
    position   int           not null,
    track_slug varchar(80)   not null,
    title      varchar(200)  not null,
    summary    varchar(600)  not null default '',
    minutes    int           not null check (minutes between 1 and 300),
    negative   numeric(4, 3) not null check (negative between 0 and 1),
    timed      boolean       not null,                -- true: every section has its own timer
    sections   jsonb         not null                 -- MockSection[] with full items (answers included)
);

-- Seconds per question a learner should aim for, per topic.
create table speed_target (
    topic   varchar(80) primary key,
    label   varchar(120) not null,
    seconds int          not null check (seconds between 5 and 600)
);

-- One row per mock a signed-in learner starts. mock_slug is a content slug or a composed id ("c-…").
create table mock_attempt (
    id             bigint generated always as identity primary key,
    learner_id     uuid          not null references learner (id) on delete cascade,
    mock_slug      text          not null,
    title          varchar(200)  not null,
    started_at     timestamptz   not null default now(),
    submitted_at   timestamptz,
    auto_submitted boolean       not null default false,
    late           boolean       not null default false,  -- submitted after the time limit plus grace
    submission     jsonb,                                  -- answers, times, problem runs, section times
    score          numeric(8, 2),
    max_score      numeric(8, 2)
);
create index mock_attempt_learner_idx on mock_attempt (learner_id, started_at desc);

-- Every graded mock question, for speed and accuracy by topic.
create table mock_answer (
    attempt_id bigint       not null references mock_attempt (id) on delete cascade,
    item_key   varchar(120) not null,
    topic      varchar(80)  not null,
    answered   boolean      not null,
    correct    boolean      not null,
    time_ms    int          check (time_ms between 0 and 86400000),
    primary key (attempt_id, item_key)
);
