-- Each customer's spend up to and including each order.
-- The totals are wrong. Fix the query.
SELECT id, customer,
       sum(amount) OVER (ORDER BY placed_on) AS spent_so_far
FROM orders
ORDER BY id;
