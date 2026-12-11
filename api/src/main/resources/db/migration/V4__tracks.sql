-- Learning portal content: tracks, levels, lessons, practice sets and items.
-- Synced from content/tracks* on every API start (TrackSync) and on a full content import.
-- Learner tables (V5) refer to these rows by key strings, never by foreign key, so a re-sync never
-- deletes anyone's progress.

create table track (
    slug             varchar(80)  primary key,
    position         int          not null,
    title            varchar(120) not null,
    tagline          varchar(300) not null default '',
    icon             varchar(40)  not null default 'book',
    pass_mark        int          not null default 70 check (pass_mark between 1 and 100),
    roadmap_mdx      text         not null default '',
    library_sections text[]       not null default '{}'
);

create table track_level (
    track_slug   varchar(80)  not null references track (slug) on delete cascade,
    level        varchar(16)  not null check (level in ('basic', 'intermediate', 'advanced', 'interview')),
    position     int          not null,
    title        varchar(120) not null,
    summary      varchar(600) not null,
    outcomes     text[]       not null default '{}',
    mistakes_mdx text         not null default '',
    primary key (track_slug, level)
);

create table track_lesson (
    track_slug    varchar(80)  not null,
    level         varchar(16)  not null,
    slug          varchar(120) not null,
    position      int          not null,
    title         varchar(200) not null,
    summary       varchar(600) not null,
    minutes       int          not null,
    review        varchar(24)  not null check (review in ('verified', 'needs-human-review')),
    prerequisites text[]       not null default '{}',
    tags          text[]       not null default '{}',
    library_topic varchar(250),
    docs          jsonb        not null default '[]',
    body_mdx      text         not null,
    primary key (track_slug, level, slug),
    foreign key (track_slug, level) references track_level (track_slug, level) on delete cascade
);

create table practice_set (
    track_slug varchar(80)  not null,
    level      varchar(16)  not null,
    slug       varchar(120) not null,
    position   int          not null,
    title      varchar(200) not null,
    summary    varchar(600) not null default '',
    primary key (track_slug, level, slug),
    foreign key (track_slug, level) references track_level (track_slug, level) on delete cascade
);

create table practice_item (
    item_key   varchar(120) primary key,
    track_slug varchar(80)  not null,
    level      varchar(16)  not null,
    set_slug   varchar(120) not null,
    position   int          not null,
    item_type  varchar(24)  not null,
    payload    jsonb        not null,
    foreign key (track_slug, level, set_slug) references practice_set (track_slug, level, slug) on delete cascade
);
create index practice_item_set_idx on practice_item (track_slug, level, set_slug, position);
