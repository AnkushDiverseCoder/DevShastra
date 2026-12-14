DELETE FROM users u
USING users k
WHERE lower(k.email) = lower(u.email)
  AND k.id < u.id;

CREATE UNIQUE INDEX users_email_ci_key ON users (lower(email));
