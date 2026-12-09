-- Library entries: X vs Y comparisons, the error encyclopedia, under-the-hood diagrams and
-- real-world system design breakdowns. One table, one format: an MDX body plus metadata.
create sequence entry_seq increment by 50;

create table entry (
    id             bigint primary key,
    kind           varchar(16)  not null check (kind in ('COMPARE', 'ERROR', 'INTERNALS', 'BREAKDOWN')),
    slug           varchar(120) not null,
    title          varchar(200) not null,
    summary        varchar(600) not null default '',
    section_slug   varchar(80),
    status         varchar(16)  not null default 'DRAFT' check (status in ('DRAFT', 'PUBLISHED')),
    body_mdx       text         not null default '',
    related_topics text[]       not null default '{}',
    tags           text[]       not null default '{}',
    version        bigint       not null default 0,
    updated_at     timestamptz  not null default now(),
    search         tsvector generated always as (
        setweight(to_tsvector('english', title), 'A') ||
        setweight(to_tsvector('english', summary), 'B') ||
        setweight(to_tsvector('english', body_mdx), 'D')) stored,
    unique (kind, slug)
);
create index entry_list_idx on entry (kind, status, title);
create index entry_section_idx on entry (section_slug);
create index entry_search_idx on entry using gin (search);
create index entry_related_topics_idx on entry using gin (related_topics);

create table entry_doc (
    entry_id bigint        not null references entry (id) on delete cascade,
    position int           not null,
    title    varchar(200)  not null,
    url      varchar(1000) not null,
    primary key (entry_id, position)
);

-- Starter templates are projects too (README + code ZIP), shown on their own page.
alter table project add column kind varchar(16) not null default 'PROJECT'
    check (kind in ('PROJECT', 'TEMPLATE'));

-- Tricky-code page: every output-prediction question in one indexed scan.
create index question_type_idx on question (qtype);
