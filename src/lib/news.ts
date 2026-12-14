import type { SupabaseClient } from '@supabase/supabase-js'
import { photosOf, type NewsBlock, type NewsKind } from '@/lib/newsShared'

// 정원 소식 조회 (2026.12.01, 서버 전용) — 목록·상세·홈 진입점(헤더 새 글 점·홈 띠)

export interface NewsListItem {
  id: string
  kind: NewsKind
  title: string
  intro: string | null
  isPinned: boolean
  publishedAt: string
  bookCount: number
  firstBook: { title: string; cover: string | null } | null
  firstPhoto: string | null // 책이 없는 글(공지 등)의 목록 썸네일
}

interface ListRow {
  id: string
  kind: NewsKind
  title: string
  intro: string | null
  is_pinned: boolean
  published_at: string
  blocks: NewsBlock[] | null
  news_post_books: { sort: number; books: { title: string; cover_image_url: string | null } | null }[]
}

const LIST_SELECT =
  'id, kind, title, intro, is_pinned, published_at, blocks, news_post_books(sort, books(title, cover_image_url))'

function toListItem(r: ListRow): NewsListItem {
  const first = [...(r.news_post_books ?? [])].sort((a, b) => a.sort - b.sort)[0]?.books ?? null
  return {
    id: r.id,
    kind: r.kind,
    title: r.title,
    intro: r.intro,
    isPinned: r.is_pinned,
    publishedAt: r.published_at,
    bookCount: r.news_post_books?.length ?? 0,
    firstBook: first ? { title: first.title, cover: first.cover_image_url } : null,
    firstPhoto: photosOf(r.blocks)[0]?.url ?? null,
  }
}

// 보이는 글 — 고정 글 먼저, 그다음 최신순. kinds를 주면 그 분류만(탭)
export async function getNewsList(supabase: SupabaseClient, limit = 10, kinds?: NewsKind[]): Promise<NewsListItem[]> {
  let q = supabase.from('news_posts').select(LIST_SELECT).is('hidden_at', null)
  if (kinds?.length) q = q.in('kind', kinds)
  const { data, error } = await q
    .order('is_pinned', { ascending: false })
    .order('published_at', { ascending: false })
    .limit(limit)
  if (error) console.error('News list error:', error)
  return ((data as unknown as ListRow[] | null) ?? []).map(toListItem)
}

// 홈 진입점: 가장 최근 글 시각(헤더 새 글 점) + 홈 띠에 올린 글. 조회 실패해도 홈은 그대로
export async function getNewsHomeInfo(
  supabase: SupabaseClient
): Promise<{ latestAt: string | null; strip: { id: string; kind: NewsKind; title: string } | null }> {
  const [{ data: latest }, { data: strip }] = await Promise.all([
    supabase.from('news_posts').select('published_at').is('hidden_at', null).order('published_at', { ascending: false }).limit(1).maybeSingle(),
    supabase.from('news_posts').select('id, kind, title').eq('show_on_home', true).is('hidden_at', null).limit(1).maybeSingle(),
  ])
  return {
    latestAt: (latest as { published_at: string } | null)?.published_at ?? null,
    strip: (strip as { id: string; kind: NewsKind; title: string } | null) ?? null,
  }
}

export interface NewsDetailBook {
  id: string
  bookKey: string
  title: string
  author: string | null
  publisher: string | null
  cover: string | null
  sourceUrl: string | null
  note: string | null
}

export interface NewsDetail {
  id: string
  kind: NewsKind
  title: string
  intro: string | null
  blocks: NewsBlock[]
  showSource: boolean
  sourceText: string | null
  publishedAt: string
  hidden: boolean
  authorName: string | null
  books: NewsDetailBook[]
}

interface DetailRow {
  id: string
  kind: NewsKind
  title: string
  intro: string | null
  blocks: NewsBlock[] | null
  show_source: boolean
  source_text: string | null
  published_at: string
  hidden_at: string | null
  users: { nickname: string | null } | null
  news_post_books: {
    sort: number
    note: string | null
    books: {
      id: string
      book_key: string
      title: string
      author: string | null
      publisher: string | null
      cover_image_url: string | null
      source_url: string | null
    } | null
  }[]
}

// 상세 — 숨긴 글은 RLS상 운영자만 받는다
export async function getNewsDetail(supabase: SupabaseClient, id: string): Promise<NewsDetail | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null
  const { data } = await supabase
    .from('news_posts')
    .select(
      'id, kind, title, intro, blocks, show_source, source_text, published_at, hidden_at, users:created_by(nickname), news_post_books(sort, note, books(id, book_key, title, author, publisher, cover_image_url, source_url))'
    )
    .eq('id', id)
    .maybeSingle()
  if (!data) return null
  const r = data as unknown as DetailRow
  return {
    id: r.id,
    kind: r.kind,
    title: r.title,
    intro: r.intro,
    blocks: Array.isArray(r.blocks) ? r.blocks : [],
    showSource: r.show_source && Boolean(r.source_text),
    sourceText: r.source_text,
    publishedAt: r.published_at,
    hidden: Boolean(r.hidden_at),
    authorName: r.users?.nickname ?? null,
    books: [...(r.news_post_books ?? [])]
      .sort((a, b) => a.sort - b.sort)
      .flatMap((nb) =>
        nb.books
          ? [
              {
                id: nb.books.id,
                bookKey: nb.books.book_key,
                title: nb.books.title,
                author: nb.books.author,
                publisher: nb.books.publisher,
                cover: nb.books.cover_image_url,
                sourceUrl: nb.books.source_url,
                note: nb.note,
              },
            ]
          : []
      ),
  }
}

// 로그인한 사람의 이 책들 상태 — 저장했는지, 기록했는지(가장 최근 기록, 삭제한 기록 제외)
export async function getMyBookStates(
  supabase: SupabaseClient,
  userId: string | undefined,
  bookIds: string[]
): Promise<{ bookmarked: Set<string>; recorded: Map<string, string> }> {
  const bookmarked = new Set<string>()
  const recorded = new Map<string, string>()
  if (!userId || bookIds.length === 0) return { bookmarked, recorded }
  const [{ data: marks }, { data: posts }] = await Promise.all([
    supabase.from('bookmarks').select('book_id').eq('user_id', userId).in('book_id', bookIds),
    supabase
      .from('posts')
      .select('id, book_id')
      .eq('user_id', userId)
      .in('book_id', bookIds)
      .is('hidden_at', null)
      .order('created_at', { ascending: false }),
  ])
  for (const m of (marks as { book_id: string }[] | null) ?? []) bookmarked.add(m.book_id)
  for (const p of (posts as { id: string; book_id: string }[] | null) ?? []) {
    if (!recorded.has(p.book_id)) recorded.set(p.book_id, p.id)
  }
  return { bookmarked, recorded }
}

// 날짜 표기 — KST 'YYYY.M.D'
export function newsDateLabel(iso: string): string {
  const k = new Date(new Date(iso).getTime() + 9 * 60 * 60 * 1000)
  return `${k.getUTCFullYear()}.${k.getUTCMonth() + 1}.${k.getUTCDate()}`
}
