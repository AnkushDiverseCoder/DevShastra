SELECT id, title
FROM tickets
WHERE status = 'open'
  AND (assignee IS NULL OR priority = 'low')
ORDER BY id;
