CREATE TABLE authors (
  id   integer PRIMARY KEY,
  name text    NOT NULL
);

CREATE TABLE posts (
  id           integer   PRIMARY KEY,
  author_id    integer   NOT NULL REFERENCES authors,
  title        text      NOT NULL,
  published_at timestamp NOT NULL
);
CREATE INDEX posts_author_feed_idx ON posts (author_id, published_at DESC, id DESC);
