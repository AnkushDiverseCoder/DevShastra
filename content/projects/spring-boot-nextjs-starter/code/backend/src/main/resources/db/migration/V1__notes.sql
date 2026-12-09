create table note (
    id         bigint generated always as identity primary key,
    title      varchar(200)  not null,
    body       text          not null default '',
    created_at timestamptz   not null default now(),
    updated_at timestamptz   not null default now(),
    version    bigint        not null default 0
);
