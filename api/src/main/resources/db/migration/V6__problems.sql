-- Coding problems (portal Phase 2). Content rows are synced with the tracks (TrackSync), so they cascade
-- from track_level. Hidden expected outputs live only here; no endpoint returns them.

create table track_problem (
    problem_key varchar(250) primary key,              -- track/level/slug
    track_slug  varchar(80)  not null,
    level       varchar(16)  not null,
    slug        varchar(120) not null,
    position    int          not null,
    title       varchar(200) not null,
    difficulty  varchar(8)   not null check (difficulty in ('easy', 'medium', 'hard')),
    payload     jsonb        not null,                 -- statement, examples, hints, approach, docs (public)
    solutions   jsonb        not null,                 -- {"java": "...", ...}; served only through its own endpoint
    unique (track_slug, level, slug),
    foreign key (track_slug, level) references track_level (track_slug, level) on delete cascade
);

create table track_problem_test (
    problem_key varchar(250) not null references track_problem (problem_key) on delete cascade,
    test_no     int          not null,
    input       text         not null,
    expected    text         not null,
    example     boolean      not null default false,
    primary key (problem_key, test_no)
);

-- Learner side: refers to problems by key, like attempts refer to items.
create table submission (
    id          bigint       generated always as identity primary key,
    learner_id  uuid         not null references learner (id) on delete cascade,
    problem_key varchar(250) not null,
    lang        varchar(16)  not null,
    verdict     varchar(24)  not null,
    passed      int          not null,
    total       int          not null,
    time_ms     int,
    code        text         not null,
    created_at  timestamptz  not null default now()
);
create index submission_learner_idx on submission (learner_id, problem_key, created_at desc);

create table hint_use (
    learner_id  uuid         not null references learner (id) on delete cascade,
    problem_key varchar(250) not null,
    hint_no     int          not null check (hint_no between 1 and 3),
    used_at     timestamptz  not null default now(),
    primary key (learner_id, problem_key, hint_no)
);
