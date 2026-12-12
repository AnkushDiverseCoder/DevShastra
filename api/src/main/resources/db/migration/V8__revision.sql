-- Portal Phase 4: SM-2 revision cards. One card per learner and practice item, created when a flashcard is
-- answered or a practice item is answered wrongly, and updated by every later attempt on that item.
create table srs_card (
    learner_id    uuid             not null references learner (id) on delete cascade,
    item_key      varchar(120)     not null,
    ease          double precision not null default 2.5 check (ease >= 1.3),
    interval_days int              not null check (interval_days >= 1),
    reps          int              not null check (reps >= 0),
    due_at        timestamptz      not null,
    last_quality  int              not null check (last_quality between 0 and 5),
    reviewed_at   timestamptz      not null,
    primary key (learner_id, item_key)
);
create index srs_card_due_idx on srs_card (learner_id, due_at);
