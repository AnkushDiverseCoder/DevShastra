CREATE TABLE customers (
  id   integer PRIMARY KEY,
  name text NOT NULL,
  city text  -- NULL when the customer did not give one
);

CREATE TABLE orders (
  id          integer PRIMARY KEY,
  customer_id integer NOT NULL REFERENCES customers (id),
  status      text NOT NULL CHECK (status IN ('paid', 'pending', 'refunded')),
  amount      numeric(10, 2) NOT NULL
);
