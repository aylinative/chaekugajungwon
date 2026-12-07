-- 되돌리기: 큐레이션 뷰 적용 전 book_feed_cards 정의(2026.12.08 실제 DB에서 저장). 끝 칸(is_curated)을 없애야 해서 drop 후 create.
begin;
drop view if exists public.book_feed_cards;
create view public.book_feed_cards with (security_invoker = true) as
 SELECT b.id AS book_id,
    b.book_key,
    b.title,
    b.cover_image_url,
    b.published_date,
    COALESCE(b.bookmark_count, 0) AS bookmark_count,
    COALESCE(b.is_board_book, false) AS is_board_book,
    s.record_count,
    s.recommend_count,
    s.reaction,
    s.density,
    s.latest_created_at,
    s.group_post_counts,
    s.op_topics,
    s.op_categories,
    s.custom_topics,
    s.op_slugs
   FROM books b
     CROSS JOIN LATERAL ( SELECT ( SELECT count(*)::integer AS count
                   FROM posts p
                  WHERE p.book_id = b.id AND p.hidden_at IS NULL) AS record_count,
            ( SELECT count(*)::integer AS count
                   FROM likes l
                  WHERE l.book_id = b.id) AS recommend_count,
            ( SELECT p.child_reaction
                   FROM posts p
                  WHERE p.book_id = b.id AND p.hidden_at IS NULL AND p.child_reaction >= 2
                  GROUP BY p.child_reaction
                  ORDER BY (count(*)) DESC, p.child_reaction DESC
                 LIMIT 1) AS reaction,
            COALESCE((( SELECT p.text_density
                   FROM posts p
                  WHERE p.book_id = b.id AND p.hidden_at IS NULL AND p.text_density IS NOT NULL
                  GROUP BY p.text_density
                  ORDER BY (count(*)) DESC, p.text_density DESC
                 LIMIT 1))::integer, 0) AS density,
            ( SELECT max(p.created_at) AS max
                   FROM posts p
                  WHERE p.book_id = b.id AND p.hidden_at IS NULL AND p.child_reaction >= 2) AS latest_created_at,
            COALESCE(( SELECT jsonb_object_agg(t.group_name, t.c) AS jsonb_object_agg
                   FROM ( SELECT pg.group_name,
                            count(*)::integer AS c
                           FROM posts p
                             JOIN post_groups pg ON pg.post_id = p.id
                          WHERE p.book_id = b.id AND p.hidden_at IS NULL AND p.child_reaction >= 2
                          GROUP BY pg.group_name) t), '{}'::jsonb) AS group_post_counts,
            COALESCE(( SELECT array_agg(t.name ORDER BY t.last_seen DESC, t.first_seq) AS array_agg
                   FROM ( SELECT DISTINCT ON (ot.name) ot.name,
                            p.created_at AS last_seen,
                            pt.seq AS first_seq
                           FROM posts p
                             JOIN post_tags pt ON pt.post_id = p.id
                             JOIN operator_tags ot ON ot.id = pt.tag_id
                          WHERE p.book_id = b.id AND p.hidden_at IS NULL AND p.child_reaction >= 2 AND pt.is_operator_tag
                          ORDER BY ot.name, p.created_at DESC, pt.seq) t), '{}'::character varying[]) AS op_topics,
            COALESCE(( SELECT array_agg(DISTINCT ot.tag_category) AS array_agg
                   FROM posts p
                     JOIN post_tags pt ON pt.post_id = p.id
                     JOIN operator_tags ot ON ot.id = pt.tag_id
                  WHERE p.book_id = b.id AND p.hidden_at IS NULL AND p.child_reaction >= 2 AND pt.is_operator_tag AND ot.tag_category IS NOT NULL), '{}'::character varying[]) AS op_categories,
            COALESCE(( SELECT array_agg(t.custom_tag ORDER BY t.last_seen DESC, t.first_seq) AS array_agg
                   FROM ( SELECT DISTINCT ON (pt.custom_tag) pt.custom_tag,
                            p.created_at AS last_seen,
                            pt.seq AS first_seq
                           FROM posts p
                             JOIN post_tags pt ON pt.post_id = p.id
                          WHERE p.book_id = b.id AND p.hidden_at IS NULL AND p.child_reaction >= 2 AND NOT pt.is_operator_tag AND pt.custom_tag IS NOT NULL
                          ORDER BY pt.custom_tag, p.created_at DESC, pt.seq) t), '{}'::character varying[]) AS custom_topics,
            COALESCE(( SELECT array_agg(t.slug ORDER BY t.last_seen DESC, t.first_seq) AS array_agg
                   FROM ( SELECT DISTINCT ON (ot.slug) ot.slug,
                            p.created_at AS last_seen,
                            pt.seq AS first_seq
                           FROM posts p
                             JOIN post_tags pt ON pt.post_id = p.id
                             JOIN operator_tags ot ON ot.id = pt.tag_id
                          WHERE p.book_id = b.id AND p.hidden_at IS NULL AND p.child_reaction >= 2 AND pt.is_operator_tag AND ot.slug IS NOT NULL
                          ORDER BY ot.slug, p.created_at DESC, pt.seq) t), '{}'::text[]) AS op_slugs) s
  WHERE (EXISTS ( SELECT 1
           FROM posts p
          WHERE p.book_id = b.id AND p.hidden_at IS NULL AND p.child_reaction >= 2));
grant select on public.book_feed_cards to anon, authenticated;
commit;
notify pgrst, 'reload schema';
