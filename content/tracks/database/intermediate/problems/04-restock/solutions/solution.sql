INSERT INTO stock (sku, quantity)
SELECT sku, sum(quantity)
FROM deliveries
GROUP BY sku
ON CONFLICT (sku) DO UPDATE
  SET quantity = stock.quantity + excluded.quantity;
