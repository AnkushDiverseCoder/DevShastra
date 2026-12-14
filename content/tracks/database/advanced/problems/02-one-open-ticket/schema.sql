CREATE TABLE tickets (
  id          integer PRIMARY KEY,
  customer_id integer NOT NULL,
  status      text    NOT NULL CHECK (status IN ('open', 'closed'))
);

-- Changes the app will try after your statements run, in order of seq:
-- 'insert' adds ticket (id, customer_id, status); 'reopen' sets ticket id back to 'open'.
CREATE TABLE attempts (
  seq         integer PRIMARY KEY,
  op          text    NOT NULL CHECK (op IN ('insert', 'reopen')),
  id          integer NOT NULL,
  customer_id integer,
  status      text
);

-- Used by the check: tries each attempt and reports whether the database accepted it.
CREATE FUNCTION run_attempts() RETURNS TABLE (seq integer, outcome text)
LANGUAGE plpgsql AS $$
DECLARE
  a record;
BEGIN
  FOR a IN SELECT * FROM attempts ORDER BY attempts.seq LOOP
    BEGIN
      IF a.op = 'insert' THEN
        INSERT INTO tickets VALUES (a.id, a.customer_id, a.status);
      ELSE
        UPDATE tickets SET status = 'open' WHERE tickets.id = a.id;
      END IF;
      seq := a.seq; outcome := 'accepted';
    EXCEPTION WHEN OTHERS THEN
      seq := a.seq; outcome := 'rejected';
    END;
    RETURN NEXT;
  END LOOP;
END $$;
