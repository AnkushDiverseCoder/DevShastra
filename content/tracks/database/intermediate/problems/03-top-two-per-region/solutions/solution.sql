SELECT region, product, revenue
FROM (
  SELECT region, product, sum(amount) AS revenue,
         rank() OVER (PARTITION BY region ORDER BY sum(amount) DESC) AS r
  FROM sales
  GROUP BY region, product
) ranked
WHERE r <= 2
ORDER BY region, revenue DESC, product;
