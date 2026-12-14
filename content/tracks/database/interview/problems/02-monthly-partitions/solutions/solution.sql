CREATE TABLE readings (
  id       integer     NOT NULL,
  sensor   text        NOT NULL,
  taken_at timestamptz NOT NULL,
  value    numeric     NOT NULL,
  PRIMARY KEY (id, taken_at)
) PARTITION BY RANGE (taken_at);

CREATE TABLE readings_2026_01 PARTITION OF readings
  FOR VALUES FROM ('2026-01-01 00:00+00') TO ('2026-02-01 00:00+00');
CREATE TABLE readings_2026_02 PARTITION OF readings
  FOR VALUES FROM ('2026-02-01 00:00+00') TO ('2026-03-01 00:00+00');
CREATE TABLE readings_2026_03 PARTITION OF readings
  FOR VALUES FROM ('2026-03-01 00:00+00') TO ('2026-04-01 00:00+00');
CREATE TABLE readings_default PARTITION OF readings DEFAULT;

INSERT INTO readings (id, sensor, taken_at, value)
SELECT id, sensor, taken_at, value FROM readings_old;

DROP TABLE readings_old;
