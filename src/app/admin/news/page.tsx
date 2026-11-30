import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { createServerSupabase, getIsOperator } from '@/lib/supabase-server'
import BookCover from '@/components/BookCover'
import NewsHideButton from '@/components/news/NewsHideButton'
import { NEWS_KIND_LABEL, type NewsKind } from '@/lib/newsShared'

export const metadata: Metadata = { title: '정원 소식 관리 | 책육아정원', robots: { index: false } }

interface Row {
  id: string
  kind: NewsKind
  title: string
  intro: string | null
  is_pinned: boolean
  show_on_home: boolean
  published_at: string
  hidden_at: string | null
  news_post_books: { sort: number; books: { title: string; cover_image_url: string | null } | null }[]
}

const dateLabel = (iso: string) => {
  const k = new Date(new Date(iso).getTime() + 9 * 60 * 60 * 1000)
  return `${k.getUTCFullYear()}.${k.getUTCMonth() + 1}.${k.getUTCDate()}`
}

// 정원 소식 관리 — 운영자가 쓴 글 목록(숨긴 글 포함) + 수정·숨김·복구 (2026.12.01)
// ※ 이용자용 목록(/news)·상세는 다음 단계. 지금은 운영자가 쓰고 고치는 곳.
export default async function AdminNewsPage() {
  const supabase = await createServerSupabase()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user || !(await getIsOperator(supabase, user.id))) redirect('/')

  const { data } = await supabase
    .from('news_posts')
    .select('id, kind, title, intro, is_pinned, show_on_home, published_at, hidden_at, news_post_books(sort, books(title, cover_image_url))')
    .order('published_at', { ascending: false })
  const rows = (data as unknown as Row[] | null) ?? []

  return (
    <div className="flex min-h-screen flex-col bg-bg">
      <header className="sticky top-0 z-30 flex items-center gap-3 border-b border-black/5 bg-bg/90 px-4 pb-3 pt-safe-3 backdrop-blur">
        <Link href="/mypage" className="text-sm text-main">
          ‹ 마이
        </Link>
        <span className="flex-1 text-base font-semibold text-text">정원 소식 관리</span>
        <Link href="/admin/news/new" className="rounded-full bg-main px-3.5 py-1.5 text-sm font-semibold text-white">
          글쓰기
        </Link>
      </header>

      <main className="mx-auto w-full max-w-md flex-1 space-y-2.5 px-4 pb-10 pt-4">
        {rows.length === 0 && (
          <p className="rounded-xl bg-surface px-4 py-8 text-center text-sm text-text/50">
            아직 쓴 소식이 없어요. 오른쪽 위 [글쓰기]로 첫 소식을 올려 보세요.
          </p>
        )}
        {rows.map((r) => {
          const first = [...r.news_post_books].sort((a, b) => a.sort - b.sort)[0]?.books
          return (
            <article
              key={r.id}
              className={`flex gap-3 rounded-2xl border border-black/5 bg-surface p-3.5 ${r.hidden_at ? 'opacity-50' : ''}`}
            >
              {first && (
                <BookCover src={first.cover_image_url} title={first.title} size="sm" className="h-20 w-14 shrink-0 rounded" />
              )}
              <div className="min-w-0 flex-1 space-y-1">
                <p className="flex flex-wrap items-center gap-1.5 text-[11px] text-text/50">
                  <span className="rounded-md bg-surface-muted px-1.5 py-0.5 font-semibold text-text/70">
                    {NEWS_KIND_LABEL[r.kind]}
                  </span>
                  {dateLabel(r.published_at)}
                  {r.is_pinned && <span>· 고정</span>}
                  {r.show_on_home && <span>· 홈 띠</span>}
                  {r.hidden_at && <span className="font-semibold">· 숨김</span>}
                </p>
                <h2 className="line-clamp-2 text-[15px] font-semibold leading-snug text-text">{r.title}</h2>
                {r.intro && <p className="truncate text-xs text-text/55">{r.intro}</p>}
                {r.kind === 'book' && <p className="text-xs font-semibold text-main">📚 책 {r.news_post_books.length}권</p>}
                <div className="flex gap-2 pt-1">
                  <Link
                    href={`/admin/news/${r.id}/edit`}
                    className="rounded-full bg-surface-muted px-3 py-1.5 text-xs text-text/70"
                  >
                    수정
                  </Link>
                  <NewsHideButton id={r.id} hidden={Boolean(r.hidden_at)} />
                </div>
              </div>
            </article>
          )
        })}
      </main>
    </div>
  )
}
