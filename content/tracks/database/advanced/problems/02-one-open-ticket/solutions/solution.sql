CREATE UNIQUE INDEX tickets_one_open ON tickets (customer_id)
  WHERE status = 'open';
