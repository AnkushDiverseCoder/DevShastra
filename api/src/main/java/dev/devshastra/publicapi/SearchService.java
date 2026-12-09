package dev.devshastra.publicapi;

import java.util.List;
import java.util.Set;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;

import dev.devshastra.catalog.ContentStatus;
import dev.devshastra.publicapi.PublicDtos.SearchHit;

/**
 * Full-text search over topics, questions, projects and library entries using PostgreSQL tsvector columns and
 * GIN indexes. Matches in snippets are wrapped in « and » so the client can highlight them
 * without rendering any HTML.
 */
@Service
public class SearchService {

    private static final int MAX_QUERY_LENGTH = 100;
    private static final String HEADLINE_OPTS = "StartSel=«,StopSel=»,MaxWords=24,MinWords=10,MaxFragments=1";

    private static final String SQL = """
            with q as (select websearch_to_tsquery('english', :query) as query)
            select * from (
                select 'topic' as kind, t.title as title,
                       ts_headline('english', t.summary, q.query, :opts) as snippet,
                       s.slug as section_slug, t.slug as topic_slug, t.slug as item_key,
                       ts_rank(t.search, q.query) * 1.5 as rank
                from topic t join section s on s.id = t.section_id, q
                where t.search @@ q.query and t.status in (:statuses)
              union all
                select 'question', qu.question,
                       ts_headline('english', qu.short_answer, q.query, :opts),
                       s.slug, t.slug, qu.qkey,
                       ts_rank(qu.search, q.query)
                from question qu join topic t on t.id = qu.topic_id join section s on s.id = t.section_id, q
                where qu.search @@ q.query and t.status in (:statuses)
              union all
                select 'project', p.title,
                       ts_headline('english', p.summary, q.query, :opts),
                       null, null, p.slug,
                       ts_rank(p.search, q.query) * 1.2
                from project p, q
                where p.search @@ q.query and p.status in (:statuses)
              union all
                select case e.kind when 'COMPARE' then 'compare' when 'ERROR' then 'errors'
                            when 'INTERNALS' then 'internals' else 'breakdowns' end, e.title,
                       ts_headline('english', e.summary, q.query, :opts),
                       null, null, e.slug,
                       ts_rank(e.search, q.query) * 1.3
                from entry e, q
                where e.search @@ q.query and e.status in (:statuses)
            ) hits
            order by rank desc, title
            limit :limit
            """;

    private final JdbcClient jdbc;
    private final List<String> statuses;

    public SearchService(JdbcClient jdbc, CatalogService catalog) {
        this.jdbc = jdbc;
        Set<ContentStatus> visible = catalog.visibleStatuses();
        this.statuses = visible.stream().map(Enum::name).toList();
    }

    public List<SearchHit> search(String rawQuery, int limit) {
        String query = rawQuery == null ? "" : rawQuery.strip();
        if (query.length() < 2) {
            return List.of();
        }
        if (query.length() > MAX_QUERY_LENGTH) {
            query = query.substring(0, MAX_QUERY_LENGTH);
        }
        int safeLimit = Math.clamp(limit, 1, 50);
        return jdbc.sql(SQL)
                .param("query", query)
                .param("opts", HEADLINE_OPTS)
                .param("statuses", statuses)
                .param("limit", safeLimit)
                .query((rs, n) -> new SearchHit(rs.getString("kind"), rs.getString("title"),
                        rs.getString("snippet"), rs.getString("section_slug"), rs.getString("topic_slug"),
                        rs.getString("item_key")))
                .list();
    }
}
