SELECT account, id AS txn_id, balance
FROM (
  SELECT account, id, balance,
         row_number() OVER (PARTITION BY account ORDER BY posted_on, id) AS n
  FROM (
    SELECT account, id, posted_on,
           sum(amount) OVER (PARTITION BY account ORDER BY posted_on, id) AS balance
    FROM txns
  ) b
  WHERE balance < 0
) neg
WHERE n = 1;
