CREATE TABLE stock (
  sku      text PRIMARY KEY,
  quantity integer NOT NULL CHECK (quantity >= 0)
);
CREATE TABLE deliveries (
  sku      text NOT NULL,
  quantity integer NOT NULL CHECK (quantity >= 0)
);
