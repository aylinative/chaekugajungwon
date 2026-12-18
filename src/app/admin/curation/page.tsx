import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { createServerSupabase, getIsOperator } from '@/lib/supabase-server'
import { LABEL_TO_EMOJI, sortGroupLabelsByAge } from '@/lib/groups'
import BookCover from '@/components/BookCover'
import BottomTabBar from '@/components/BottomTabBar'

export const metadata: Metadata = { title: '큐레이션 책 | 책육아정원', robots: { index: false } }

// 운영자 전용: 큐레이션 책 목록 (2026.12.18 운영자)
// 큐레이션 책 = 운영자가 추천 시기(books.operator_groups) 또는 주제(book_topics)를 단 책.
// 기록 없는 큐레이션 책을 운영자가 아이와 읽고 기록으로 채우려고 — 기본은 기록 적은 순(0개 먼저).
// 기록 수 = 지우지 않은 모든 사람의 기록(재독 포함). 큐레이션 데이터·기록은 화면에서만 합쳐 보여 주고 고치지 않는다.
type Book = {
  id: string
  book_key: string
  title: string
  cover_image_url: string | null
  operator_groups: string[] | null
}
type TopicRow = {
  book_id: string
  created_at: string
  operator_tags: { id: string; name: string; level: string; parent_id: string | null } | null
}

const PAGE = 1000

async function fetchAll<T>(load: (from: number, to: number) => PromiseLike<{ data: unknown[] | null; error: unknown }>): Promise<T[]> {
  const rows: T[] = []
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await load(from, from + PAGE - 1)
    if (error) throw error
    if (!data || data.length === 0) break
    rows.push(...(data as T[]))
    if (data.length < PAGE) break
  }
  return rows
}

export default async function AdminCurationPage({ searchParams }: { searchParams: Promise<{ sort?: string }> }) {
  const sort = (await searchParams).sort === 'many' ? 'many' : 'few'
  const supabase = await createServerSupabase()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user || !(await getIsOperator(supabase, user.id))) redirect('/')

  const [groupBooks, topicRows] = await Promise.all([
    fetchAll<Book>((from, to) =>
      supabase
        .from('books')
        .select('id, book_key, title, cover_image_url, operator_groups')
        .neq('operator_groups', '{}')
        .order('id', { ascending: true })
        .range(from, to),
    ),
    fetchAll<TopicRow>((from, to) =>
      supabase
        .from('book_topics')
        .select('book_id, created_at, operator_tags(id, name, level, parent_id)')
        .eq('added_by_role', 'operator')
        .order('book_id', { ascending: true })
        .order('tag_id', { ascending: true })
        .range(from, to),
    ),
  ])

  // 주제만 있고 시기는 없는 책도 큐레이션으로 — 그 책 정보를 따로 받음
  const known = new Set(groupBooks.map((b) => b.id))
  const topicOnlyIds = [...new Set(topicRows.map((t) => t.book_id))].filter((id) => !known.has(id))
  const topicOnlyBooks: Book[] = []
  for (let i = 0; i < topicOnlyIds.length; i += 200) {
    const { data, error } = await supabase
      .from('books')
      .select('id, book_key, title, cover_image_url, operator_groups')
      .in('id', topicOnlyIds.slice(i, i + 200))
    if (error) throw error
    topicOnlyBooks.push(...((data as Book[] | null) ?? []))
  }
  const books = [...groupBooks, ...topicOnlyBooks]
  const ids = books.map((b) => b.id)

  // 기록 수 + 내 기록 여부 (지운 기록 제외)
  const posts: { book_id: string; user_id: string }[] = []
  for (let i = 0; i < ids.length; i += 200) {
    const chunk = ids.slice(i, i + 200)
    posts.push(
      ...(await fetchAll<{ book_id: string; user_id: string }>((from, to) =>
        supabase
          .from('posts')
          .select('book_id, user_id')
          .in('book_id', chunk)
          .is('hidden_at', null)
          .order('id', { ascending: true })
          .range(from, to),
      )),
    )
  }
  const recordCount = new Map<string, number>()
  const mine = new Set<string>()
  for (const p of posts) {
    recordCount.set(p.book_id, (recordCount.get(p.book_id) ?? 0) + 1)
    if (p.user_id === user.id) mine.add(p.book_id)
  }

  // 주제 — 세부가 있으면 세부 이름만(표시 규칙과 같음), 최근 등록 시각(같은 기록 수일 때 최근 넣은 책 먼저)
  const topicsByBook = new Map<string, NonNullable<TopicRow['operator_tags']>[]>()
  const addedAt = new Map<string, string>()
  for (const t of topicRows) {
    if (t.operator_tags) topicsByBook.set(t.book_id, [...(topicsByBook.get(t.book_id) ?? []), t.operator_tags])
    if ((addedAt.get(t.book_id) ?? '') < t.created_at) addedAt.set(t.book_id, t.created_at)
  }
  const topicNames = (bookId: string) => {
    const tags = topicsByBook.get(bookId) ?? []
    const parentsWithDetail = new Set(tags.filter((t) => t.level === 'detail').map((t) => t.parent_id))
    return tags.filter((t) => !parentsWithDetail.has(t.id)).map((t) => t.name)
  }

  const rows = books
    .map((b) => ({ ...b, count: recordCount.get(b.id) ?? 0, mine: mine.has(b.id), topics: topicNames(b.id) }))
    .sort((a, b) => {
      const diff = sort === 'few' ? a.count - b.count : b.count - a.count
      if (diff !== 0) return diff
      return (addedAt.get(b.id) ?? '').localeCompare(addedAt.get(a.id) ?? '') || a.title.localeCompare(b.title, 'ko')
    })
  const noRecord = rows.filter((r) => r.count === 0).length

  return (
    <div className="flex min-h-screen flex-col bg-bg">
      <header className="sticky top-0 z-30 flex items-center gap-3 border-b border-black/5 bg-bg/90 px-4 pb-3 pt-safe-3 backdrop-blur">
        <Link href="/mypage" className="text-sm text-main">
          ‹ 마이
        </Link>
        <span className="flex-1 text-base font-semibold text-text">큐레이션 책</span>
      </header>

      <main className="mx-auto w-full max-w-md flex-1 space-y-4 px-4 pb-24 pt-4">
        <p className="text-sm text-text/70">
          전체 <b className="text-text">{rows.length}</b>권 · 기록 없는 책 <b className="text-text">{noRecord}</b>권
        </p>

        <nav className="flex gap-2" aria-label="정렬">
          {([
            ['few', '기록 적은 순', '/admin/curation'],
            ['many', '기록 많은 순', '/admin/curation?sort=many'],
          ] as const).map(([key, label, href]) => (
            <Link
              key={key}
              href={href}
              replace
              aria-current={sort === key ? 'page' : undefined}
              className={`rounded-full px-4 py-1.5 text-sm font-medium ${
                sort === key ? 'bg-main text-white' : 'bg-surface-muted text-text/60'
              }`}
            >
              {label}
            </Link>
          ))}
        </nav>

        {rows.length === 0 ? (
          <p className="py-10 text-center text-sm text-text/50">큐레이션 책이 아직 없어요.</p>
        ) : (
          <ul className="divide-y divide-black/5 rounded-2xl bg-surface shadow-sm">
            {rows.map((r) => {
              const key = encodeURIComponent(r.book_key)
              const groups = sortGroupLabelsByAge(r.operator_groups ?? [])
              return (
                <li key={r.id} className="flex gap-3 px-3 py-3">
                  <Link href={`/book/${key}`} className="shrink-0">
                    <BookCover src={r.cover_image_url} title={r.title} size="sm" className="h-[72px] w-12 rounded" />
                  </Link>
                  <div className="min-w-0 flex-1">
                    <Link href={`/book/${key}`} className="line-clamp-2 text-sm font-medium text-text">
                      {r.title}
                    </Link>
                    {groups.length > 0 && (
                      <p className="mt-0.5 text-xs text-text/60">
                        {groups.map((g) => `${LABEL_TO_EMOJI[g] ?? ''}${g}`).join(' ')}
                      </p>
                    )}
                    {r.topics.length > 0 && (
                      <p className="mt-0.5 line-clamp-1 text-xs text-text/45">{r.topics.map((t) => `#${t}`).join(' ')}</p>
                    )}
                    <div className="mt-1.5 flex items-center gap-2 text-xs">
                      <span className={r.count === 0 ? 'font-semibold text-point' : 'text-text/60'}>
                        {r.count === 0 ? '기록 없음' : `기록 ${r.count}개`}
                      </span>
                      {r.mine ? (
                        <span className="text-text/45">· 내 기록 있음</span>
                      ) : (
                        <Link
                          href={`/recommend/create?book=${key}`}
                          className="ml-auto rounded-full border border-main/40 px-2.5 py-1 text-main"
                        >
                          기록 남기기
                        </Link>
                      )}
                    </div>
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </main>

      <BottomTabBar />
    </div>
  )
}
