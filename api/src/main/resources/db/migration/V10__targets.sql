-- Portal Phase 4: readiness targets from content/targets.yaml, replaced by TrackSync with the tracks.
create table learn_target (
    slug     varchar(80)  primary key,
    position int          not null,
    title    varchar(200) not null,
    summary  text         not null,
    tracks   jsonb        not null
);
