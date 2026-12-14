SELECT p.id, p.title, p.published_at
FROM posts p
WHERE NOT EXISTS (SELECT 1 FROM page_cursor)
   OR (p.published_at, p.id) < (SELECT published_at, id FROM page_cursor)
ORDER BY p.published_at DESC, p.id DESC
LIMIT 5;
