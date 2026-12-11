SELECT id, customer,
       sum(amount) OVER (PARTITION BY customer ORDER BY placed_on, id) AS spent_so_far
FROM orders
ORDER BY id;
