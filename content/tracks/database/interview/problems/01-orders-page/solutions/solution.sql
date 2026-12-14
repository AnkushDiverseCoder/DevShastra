SELECT p.pos,
       o.id                    AS order_id,
       c.name                  AS customer,
       COALESCE(l.items, 0)    AS items,
       COALESCE(l.total, 0)    AS total_paise,
       COALESCE(y.paid, 0)     AS paid_paise
FROM page p
JOIN orders o         ON o.id = p.order_id
LEFT JOIN customers c ON c.id = o.customer_id
LEFT JOIN (
  SELECT order_id, sum(qty) AS items, sum(qty * price_paise) AS total
  FROM order_lines
  WHERE order_id IN (SELECT order_id FROM page)
  GROUP BY order_id
) l ON l.order_id = o.id
LEFT JOIN (
  SELECT order_id, sum(amount_paise) AS paid
  FROM payments
  WHERE order_id IN (SELECT order_id FROM page)
  GROUP BY order_id
) y ON y.order_id = o.id
ORDER BY p.pos;
