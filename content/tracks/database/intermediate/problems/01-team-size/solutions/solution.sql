WITH RECURSIVE pairs AS (
  SELECT manager_id AS boss, id AS member
  FROM staff
  WHERE manager_id IS NOT NULL
  UNION ALL
  SELECT s.manager_id, p.member
  FROM pairs p
  JOIN staff s ON s.id = p.boss
  WHERE s.manager_id IS NOT NULL
)
SELECT s.name, count(*) AS team_size
FROM pairs p
JOIN staff s ON s.id = p.boss
GROUP BY s.id, s.name;
