-- DevShastra schema. PostgreSQL is the single source of truth for all content.

create sequence section_seq increment by 50;
create sequence topic_seq increment by 50;
create sequence question_seq increment by 50;
create sequence project_seq increment by 50;

create table section (
    id         bigint primary key,
    slug       varchar(80)  not null unique,
    title      varchar(120) not null,
    tagline    varchar(300) not null default '',
    icon       varchar(40)  not null default 'book',
    position   int          not null,
    version    bigint       not null default 0,
    updated_at timestamptz  not null default now()
);

create table topic (
    id             bigint primary key,
    section_id     bigint       not null references section (id) on delete cascade,
    slug           varchar(120) not null,
    title          varchar(200) not null,
    summary        varchar(600) not null default '',
    position       int          not null,
    read_minutes   int          not null default 10,
    status         varchar(16)  not null default 'DRAFT' check (status in ('DRAFT', 'PUBLISHED')),
    lesson_mdx     text         not null default '',
    cheatsheet_mdx text         not null default '',
    prerequisites  text[]       not null default '{}',
    tags           text[]       not null default '{}',
    version        bigint       not null default 0,
    updated_at     timestamptz  not null default now(),
    search         tsvector generated always as (
        setweight(to_tsvector('english', title), 'A') ||
        setweight(to_tsvector('english', summary), 'B') ||
        setweight(to_tsvector('english', lesson_mdx), 'D')) stored,
    unique (section_id, slug)
);
create index topic_section_position_idx on topic (section_id, position);
create index topic_search_idx on topic using gin (search);

create table topic_doc (
    topic_id bigint        not null references topic (id) on delete cascade,
    position int           not null,
    title    varchar(200)  not null,
    url      varchar(1000) not null,
    primary key (topic_id, position)
);

create table question (
    id           bigint primary key,
    topic_id     bigint        not null references topic (id) on delete cascade,
    qkey         varchar(120)  not null,
    position     int           not null,
    level        varchar(16)   not null check (level in ('MEDIUM', 'HARD', 'ADVANCED')),
    qtype        varchar(16)   not null check (qtype in ('CONCEPT', 'OUTPUT', 'CODE', 'DEBUG', 'SCENARIO', 'INTERNALS')),
    question     text          not null,
    short_answer text          not null,
    answer       text          not null,
    code         text          not null default '',
    code_lang    varchar(20)   not null default '',
    follow_ups   text[]        not null default '{}',
    mistakes     text[]        not null default '{}',
    docs_url     varchar(1000) not null,
    tags         text[]        not null default '{}',
    version      bigint        not null default 0,
    search       tsvector generated always as (
        setweight(to_tsvector('english', question), 'A') ||
        setweight(to_tsvector('english', short_answer), 'B') ||
        setweight(to_tsvector('english', answer), 'C')) stored,
    unique (topic_id, qkey)
);
create index question_topic_position_idx on question (topic_id, position);
create index question_search_idx on question using gin (search);

create table project (
    id             bigint primary key,
    slug           varchar(120) not null unique,
    title          varchar(200) not null,
    summary        varchar(600) not null default '',
    level          varchar(16)  not null check (level in ('MEDIUM', 'HARD', 'ADVANCED')),
    status         varchar(16)  not null default 'DRAFT' check (status in ('DRAFT', 'PUBLISHED')),
    section_slug   varchar(80),
    related_topics text[]       not null default '{}',
    tags           text[]       not null default '{}',
    stack          text[]       not null default '{}',
    scale_target   varchar(300) not null default '',
    readme_mdx     text         not null default '',
    version        bigint       not null default 0,
    updated_at     timestamptz  not null default now(),
    search         tsvector generated always as (
        setweight(to_tsvector('english', title), 'A') ||
        setweight(to_tsvector('english', summary), 'B') ||
        setweight(to_tsvector('english', readme_mdx), 'D')) stored
);
create index project_search_idx on project using gin (search);
create index project_related_topics_idx on project using gin (related_topics);

-- Project source code, stored as a ready-to-download ZIP. Kept in its own table so
-- reading a project never loads the blob.
create table project_code (
    project_id  bigint primary key references project (id) on delete cascade,
    zip         bytea       not null,
    size_bytes  bigint      not null,
    sha256      varchar(64) not null,
    uploaded_at timestamptz not null default now()
);
