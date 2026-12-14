CREATE TABLE customers (
  id   integer PRIMARY KEY,
  name text    NOT NULL
);

-- customer_id is NULL for a guest checkout.
CREATE TABLE orders (
  id          integer   PRIMARY KEY,
  customer_id integer   REFERENCES customers,
  placed_at   timestamp NOT NULL
);

CREATE TABLE order_lines (
  order_id    integer NOT NULL REFERENCES orders,
  sku         text    NOT NULL,
  qty         integer NOT NULL CHECK (qty > 0),
  price_paise integer NOT NULL CHECK (price_paise >= 0),
  PRIMARY KEY (order_id, sku)
);

CREATE TABLE payments (
  id           integer PRIMARY KEY,
  order_id     integer NOT NULL REFERENCES orders,
  amount_paise integer NOT NULL CHECK (amount_paise > 0)
);
CREATE INDEX payments_order_idx ON payments (order_id);

-- The orders shown on the current page, in display order.
CREATE TABLE page (
  pos      integer PRIMARY KEY,
  order_id integer NOT NULL UNIQUE REFERENCES orders
);
