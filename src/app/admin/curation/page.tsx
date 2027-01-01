import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { createServerSupabase, getIsOperator } from '@/lib/supabase-server'
import BottomTabBar from '@/components/BottomTabBar'
import CurationList, { type CurationItem } from '@/components/admin/CurationList'

export const metadata: Metadata = { title: '큐레이션 책 | 책육아정원', robots: { index: false } }

// 운영자 전용: 큐레이션 책 목록 (2026.12.18 운영자 → 2027.01.01 data 탭 요청으로 개편)
// 큐레이션 책 = 운영자가 추천 시기(books.operator_groups) 또는 주제(book_topics added_by_role='operator')를 단 책.
// - 지우지 않은 기록이 1건이라도 생긴 책은 목록에서 뺀다(큐레이션 정보는 그대로, 화면에서만) → 남는 건 '아직 기록 없는 큐레이션 책'.
//   그래서 예전 기록 수·'내 기록 있음'·?sort=many는 없앰. 정렬 = 등록순(운영자 주제를 가장 최근에 넣은 책 먼저, 같으면 제목).
// - 책마다 [수정](시기·글밥량·주제) [삭제](큐레이션에서 빼기) — components/admin/CurationList + /api/curation/[bookId].
type Book = {
  id: string
  book_key: string
  title: string
  cover_image_url: string | null
  operator_groups: string[] | null
  operator_density: number | null
}
type TopicRow = {
  book_id: string
  created_at: string
  operator_tags: { id: string; slug: string; name: string; level: string; parent_id: string | null } | null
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

export default async function AdminCurationPage() {
  const supabase = await createServerSupabase()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user || !(await getIsOperator(supabase, user.id))) redirect('/')

  const [groupBooks, topicRows] = await Promise.all([
    fetchAll<Book>((from, to) =>
      supabase
        .from('books')
        .select('id, book_key, title, cover_image_url, operator_groups, operator_density')
        .neq('operator_groups', '{}')
        .order('id', { ascending: true })
        .range(from, to),
    ),
    fetchAll<TopicRow>((from, to) =>
      supabase
        .from('book_topics')
        .select('book_id, created_at, operator_tags(id, slug, name, level, parent_id)')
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
      .select('id, book_key, title, cover_image_url, operator_groups, operator_density')
      .in('id', topicOnlyIds.slice(i, i + 200))
    if (error) throw error
    topicOnlyBooks.push(...((data as Book[] | null) ?? []))
  }
  const books = [...groupBooks, ...topicOnlyBooks]
  const ids = books.map((b) => b.id)

  // 지우지 않은 기록이 있는 책 → 목록에서 뺌
  const withRecord = new Set<string>()
  for (let i = 0; i < ids.length; i += 200) {
    const chunk = ids.slice(i, i + 200)
    const rows = await fetchAll<{ book_id: string }>((from, to) =>
      supabase.from('posts').select('book_id').in('book_id', chunk).is('hidden_at', null).order('id', { ascending: true }).range(from, to),
    )
    for (const p of rows) withRecord.add(p.book_id)
  }

  // 주제 — 세부가 있으면 세부 이름만(표시 규칙과 같음), 최근 등록 시각(정렬용)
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

  const items: CurationItem[] = books
    .filter((b) => !withRecord.has(b.id))
    .sort((a, b) => (addedAt.get(b.id) ?? '').localeCompare(addedAt.get(a.id) ?? '') || a.title.localeCompare(b.title, 'ko'))
    .map((b) => ({
      id: b.id,
      bookKey: b.book_key,
      title: b.title,
      cover: b.cover_image_url,
      groups: b.operator_groups ?? [],
      density: b.operator_density ?? null,
      topicSlugs: (topicsByBook.get(b.id) ?? []).map((t) => t.slug),
      topicNames: topicNames(b.id),
    }))

  return (
    <div className="flex min-h-screen flex-col bg-bg">
      <header className="sticky top-0 z-30 flex items-center gap-3 border-b border-black/5 bg-bg/90 px-4 pb-3 pt-safe-3 backdrop-blur">
        <Link href="/mypage" className="text-sm text-main">
          ‹ 마이
        </Link>
        <span className="flex-1 text-base font-semibold text-text">큐레이션 책</span>
      </header>

      <main className="mx-auto w-full max-w-md flex-1 space-y-4 px-4 pb-24 pt-4">
        {/* 머리글 숫자(기록 없는 N권 · 전체 큐레이션 M권)도 목록 컴포넌트가 그린다 — 화면에서 빼면 바로 줄어들게 */}
        <CurationList items={items} totalCurated={books.length} />
      </main>

      <BottomTabBar />
    </div>
  )
}
