CREATE TABLE orders (
  id        integer PRIMARY KEY,
  customer  text NOT NULL,
  placed_on date NOT NULL,
  amount    numeric(10, 2) NOT NULL
);
