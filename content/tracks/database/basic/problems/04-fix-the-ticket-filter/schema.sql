CREATE TABLE tickets (
  id       integer PRIMARY KEY,
  title    text NOT NULL,
  status   text NOT NULL CHECK (status IN ('open', 'closed')),
  priority text NOT NULL CHECK (priority IN ('low', 'normal', 'high')),
  assignee text  -- NULL when nobody owns the ticket
);
