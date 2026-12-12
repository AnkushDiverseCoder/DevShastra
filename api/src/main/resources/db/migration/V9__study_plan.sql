-- Portal Phase 4: one study plan per learner, made and edited in the browser (web/src/lib/learn/plan.ts).
create table learner_plan (
    learner_id uuid        primary key references learner (id) on delete cascade,
    plan       jsonb       not null,
    updated_at timestamptz not null default now()
);
