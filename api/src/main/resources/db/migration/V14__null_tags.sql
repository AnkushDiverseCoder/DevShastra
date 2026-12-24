-- A tag written as null without quotes in YAML was stored as an empty value, and the questions API failed
-- on it (three questions of Java Core "Strings"). The tag meant the word "null". The loader now rejects this.
update question set tags = array_replace(tags, null, 'null') where array_position(tags, null) is not null;
