CREATE TABLE customers (
  id   integer PRIMARY KEY,
  name text NOT NULL,
  city text
);

CREATE TABLE orders (
  id          integer PRIMARY KEY,
  customer_id integer REFERENCES customers (id),  -- NULL for a guest checkout
  placed_on   date NOT NULL,
  amount      numeric(10, 2) NOT NULL
);
