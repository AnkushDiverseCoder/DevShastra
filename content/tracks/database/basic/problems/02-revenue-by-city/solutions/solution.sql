SELECT COALESCE(c.city, 'Unknown') AS city,
       SUM(o.amount) AS revenue
FROM orders AS o
JOIN customers AS c ON c.id = o.customer_id
WHERE o.status = 'paid'
GROUP BY COALESCE(c.city, 'Unknown')
HAVING SUM(o.amount) >= 1000
ORDER BY revenue DESC, city;
