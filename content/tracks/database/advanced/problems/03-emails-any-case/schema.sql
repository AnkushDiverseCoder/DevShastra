CREATE TABLE users (
  id    integer PRIMARY KEY,
  email text    NOT NULL
);

-- Sign-ups the app will try after your statements run, in order of seq.
CREATE TABLE signups (
  seq   integer PRIMARY KEY,
  id    integer NOT NULL,
  email text    NOT NULL
);

-- Used by the check: tries each sign-up, then lists every user.
CREATE FUNCTION check_result() RETURNS TABLE (item text, result text)
LANGUAGE plpgsql AS $$
DECLARE
  s record;
BEGIN
  FOR s IN SELECT * FROM signups ORDER BY signups.seq LOOP
    BEGIN
      INSERT INTO users VALUES (s.id, s.email);
      item := 'signup ' || s.seq; result := 'accepted';
    EXCEPTION WHEN OTHERS THEN
      item := 'signup ' || s.seq; result := 'rejected';
    END;
    RETURN NEXT;
  END LOOP;
  RETURN QUERY SELECT 'user ' || u.id, u.email FROM users u;
END $$;
