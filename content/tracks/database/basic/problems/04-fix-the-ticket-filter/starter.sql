-- Open tickets that nobody owns or that are low priority.
-- This query returns the wrong rows. Fix it.
SELECT id, title
FROM tickets
WHERE assignee = NULL OR priority = 'low' AND status = 'open'
ORDER BY id;
