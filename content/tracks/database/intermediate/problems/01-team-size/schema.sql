CREATE TABLE staff (
  id         integer PRIMARY KEY,
  name       text NOT NULL,
  manager_id integer REFERENCES staff (id)  -- NULL at the top
);
