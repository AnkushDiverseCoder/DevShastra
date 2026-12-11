-- One row: the date the report is run for.
CREATE TABLE report (
  today date NOT NULL
);

CREATE TABLE shipments (
  id           integer PRIMARY KEY,
  order_ref    text NOT NULL UNIQUE,
  promised_on  date NOT NULL,
  delivered_on date  -- NULL while the parcel is on its way
);
