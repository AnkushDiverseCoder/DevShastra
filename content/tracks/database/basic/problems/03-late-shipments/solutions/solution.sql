SELECT s.order_ref,
       COALESCE(s.delivered_on, r.today) - s.promised_on AS days_late
FROM shipments AS s
CROSS JOIN report AS r
WHERE COALESCE(s.delivered_on, r.today) > s.promised_on
ORDER BY days_late DESC, s.order_ref;
