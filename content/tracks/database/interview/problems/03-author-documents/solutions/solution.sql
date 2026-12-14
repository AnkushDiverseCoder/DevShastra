SELECT a.id AS author_id,
       jsonb_build_object(
         'name', a.name,
         'post_count', (SELECT count(*) FROM posts p WHERE p.author_id = a.id),
         'latest', COALESCE(
           (SELECT jsonb_agg(jsonb_build_object('id', l.id, 'title', l.title)
                             ORDER BY l.published_at DESC, l.id DESC)
            FROM (SELECT p.id, p.title, p.published_at
                  FROM posts p
                  WHERE p.author_id = a.id
                  ORDER BY p.published_at DESC, p.id DESC
                  LIMIT 3) l),
           '[]'::jsonb)
       ) AS doc
FROM authors a
ORDER BY a.id;
