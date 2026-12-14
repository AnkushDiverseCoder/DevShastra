CREATE TABLE posts (
  id           integer   PRIMARY KEY,
  title        text      NOT NULL,
  published_at timestamp NOT NULL
);
CREATE INDEX posts_feed_idx ON posts (published_at DESC, id DESC);

-- The last post shown on the previous page. Empty on the first page.
CREATE TABLE page_cursor (
  published_at timestamp NOT NULL,
  id           integer   NOT NULL
);
