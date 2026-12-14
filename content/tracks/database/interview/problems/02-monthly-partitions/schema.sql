-- The table to replace.
CREATE TABLE readings_old (
  id       integer     NOT NULL,
  sensor   text        NOT NULL,
  taken_at timestamptz NOT NULL,
  value    numeric     NOT NULL
);

-- Rows the app will insert into readings after your statements run, in order of seq.
CREATE TABLE probes (
  seq      integer     PRIMARY KEY,
  id       integer     NOT NULL,
  sensor   text        NOT NULL,
  taken_at timestamptz NOT NULL,
  value    numeric     NOT NULL
);

-- Used by the check: describes readings, counts each partition, then tries each probe.
CREATE FUNCTION check_result() RETURNS TABLE (item text, result text)
LANGUAGE plpgsql AS $$
DECLARE
  part text;
  n bigint;
  p record;
  landed text;
BEGIN
  item := 'a readings_old';
  result := CASE WHEN to_regclass('readings_old') IS NULL THEN 'dropped' ELSE 'still there' END;
  RETURN NEXT;

  item := 'b readings';
  SELECT CASE c.relkind WHEN 'p' THEN 'partitioned' WHEN 'r' THEN 'plain table' ELSE 'other' END
    INTO result
    FROM pg_class c WHERE c.oid = to_regclass('readings');
  result := coalesce(result, 'missing');
  RETURN NEXT;

  item := 'c primary key';
  SELECT string_agg(a.attname, ', ' ORDER BY a.attname) INTO result
    FROM pg_constraint k
    JOIN pg_attribute a ON a.attrelid = k.conrelid AND a.attnum = ANY (k.conkey)
    WHERE k.conrelid = to_regclass('readings') AND k.contype = 'p';
  result := coalesce(result, 'none');
  RETURN NEXT;

  FOREACH part IN ARRAY ARRAY['readings_2026_01', 'readings_2026_02', 'readings_2026_03', 'readings_default'] LOOP
    item := 'd rows in ' || part;
    IF to_regclass(part) IS NULL THEN
      result := 'missing';
    ELSE
      EXECUTE format('SELECT count(*) FROM %I', part) INTO n;
      result := n::text;
    END IF;
    RETURN NEXT;
  END LOOP;

  FOR p IN SELECT * FROM probes ORDER BY probes.seq LOOP
    item := 'e probe ' || lpad(p.seq::text, 3, '0');
    BEGIN
      EXECUTE 'INSERT INTO readings (id, sensor, taken_at, value) VALUES ($1, $2, $3, $4) RETURNING tableoid::regclass::text'
        INTO landed USING p.id, p.sensor, p.taken_at, p.value;
      result := landed;
    EXCEPTION WHEN OTHERS THEN
      result := 'rejected';
    END;
    RETURN NEXT;
  END LOOP;
END $$;
