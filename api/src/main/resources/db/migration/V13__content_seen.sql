-- Library content already taken from the content folder, one key per section, topic, project or entry
-- ('topic:java-core/strings'). On every start the API adds what is not listed here, so a page that an
-- admin deleted or renamed does not come back.
create table content_seen (
    content_key varchar(300) primary key,
    seen_at     timestamptz not null default now()
);
