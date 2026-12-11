CREATE TABLE txns (
  id        integer PRIMARY KEY,
  account   text NOT NULL,
  posted_on date NOT NULL,
  amount    numeric(10, 2) NOT NULL  -- negative for a withdrawal
);
