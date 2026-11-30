import type { Metadata } from 'next'
import Link from 'next/link'
import { createServerSupabase, getIsOperator } from '@/lib/supabase-server'
import { getNewsList, newsDateLabel, type NewsListItem } from '@/lib/news'
import { NEWS_KIND_LABEL, type NewsKind } from '@/lib/newsShared'
import BottomTabBar from '@/components/BottomTabBar'
import BookCover from '@/components/BookCover'
import NewsBadge from '@/components/news/NewsBadge'
import NewsSeenMarker from '@/components/news/NewsSeenMarker'

export const metadata: Metadata = {
  title: '정원 소식 | 책육아정원',
  description: '책육아정원의 공지, 그림책 신간·서점 소식, 책육아 이야기',
  alternates: { canonical: '/news' },
}

const TABS: { value: NewsKind | 'all'; label: string }[] = [
  { value: 'all', label: '전체' },
  { value: 'notice', label: NEWS_KIND_LABEL.notice },
  { value: 'book', label: NEWS_KIND_LABEL.book },
  { value: 'guide', label: NEWS_KIND_LABEL.guide },
]

// 정원 소식 목록 (2026.12.01) — 시안 News.dc.html
//   탭: 전체/공지/책 소식/책육아. 공지는 맨 위 한 줄 목록('책 소식'·'책육아' 탭에서는 숨김), 나머지는 카드.
//   카드 썸네일은 글에 넣은 첫 책 표지 1장(운영자 확정 A안) + '📚 책 N권'
export default async function NewsPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const { tab: rawTab } = await searchParams
  const tab = TABS.some((t) => t.value === rawTab) ? (rawTab as NewsKind | 'all') : 'all'

  const supabase = await createServerSupabase()
  const [
    {
      data: { user },
    },
    posts,
  ] = await Promise.all([supabase.auth.getUser(), getNewsList(supabase, 100, tab === 'all' ? undefined : tab)])
  const isOperator = user ? await getIsOperator(supabase, user.id) : false

  const latestAt = posts.reduce<string | null>((max, p) => (!max || p.publishedAt > max ? p.publishedAt : max), null)
  const notices = tab === 'all' || tab === 'notice' ? posts.filter((p) => p.kind === 'notice') : []
  const cards = tab === 'notice' ? [] : posts.filter((p) => p.kind !== 'notice' && (tab === 'all' || p.kind === tab))

  return (
    <div className="flex min-h-screen flex-col bg-bg">
      <NewsSeenMarker latestAt={latestAt} />
      <header className="sticky top-0 z-30 flex items-center gap-3 border-b border-black/5 bg-bg/90 px-4 pb-3 pt-safe-3 backdrop-blur">
        <Link href="/" className="text-sm text-main">
          ‹ 홈
        </Link>
        <h1 className="flex-1 text-base font-semibold text-text">정원 소식</h1>
        {isOperator && (
          <Link href="/admin/news/new" className="rounded-full border border-main/40 px-3 py-1 text-sm font-medium text-main">
            글쓰기
          </Link>
        )}
      </header>

      <main className="mx-auto w-full max-w-md flex-1 space-y-3 px-4 pb-24 pt-3">
        <nav className="flex gap-1.5 overflow-x-auto" aria-label="분류">
          {TABS.map((t) => (
            <Link
              key={t.value}
              href={t.value === 'all' ? '/news' : `/news?tab=${t.value}`}
              aria-current={tab === t.value ? 'page' : undefined}
              className={`shrink-0 rounded-full px-3.5 py-2 text-[13px] ${
                tab === t.value ? 'bg-main font-semibold text-white' : 'bg-surface-muted text-text/70'
              }`}
            >
              {t.label}
            </Link>
          ))}
        </nav>

        {notices.length > 0 && (
          <ul className="divide-y divide-black/5 rounded-2xl bg-surface">
            {notices.map((n) => (
              <li key={n.id}>
                <Link href={`/news/${n.id}`} className="flex min-h-12 items-center gap-2 px-3.5 py-2.5">
                  <NewsBadge kind="notice" />
                  <span className="min-w-0 flex-1 truncate text-sm text-text">{n.title}</span>
                  <span className="shrink-0 text-[11px] text-text/40">{newsDateLabel(n.publishedAt)}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}

        {cards.map((p) => (
          <NewsCard key={p.id} post={p} />
        ))}

        {notices.length === 0 && cards.length === 0 && (
          <p className="py-16 text-center text-sm text-text/45">아직 올라온 소식이 없어요.</p>
        )}
      </main>

      <BottomTabBar />
    </div>
  )
}

function NewsCard({ post }: { post: NewsListItem }) {
  return (
    <Link href={`/news/${post.id}`} className="flex gap-3 rounded-2xl border border-black/5 bg-surface p-3.5 active:opacity-80">
      {post.firstBook && (
        <BookCover src={post.firstBook.cover} title={post.firstBook.title} size="sm" className="h-20 w-14 shrink-0 rounded" />
      )}
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <p className="flex items-center gap-1.5 text-[11px] text-text/45">
          <NewsBadge kind={post.kind} />
          {newsDateLabel(post.publishedAt)}
          {post.isPinned && <span>· 고정</span>}
        </p>
        <h2 className="line-clamp-2 text-[15px] font-semibold leading-snug text-text">{post.title}</h2>
        {post.intro && <p className="truncate text-[13px] text-text/55">{post.intro}</p>}
        {post.kind === 'book' && post.bookCount > 0 && (
          <p className="text-xs font-semibold text-main">📚 책 {post.bookCount}권</p>
        )}
      </div>
    </Link>
  )
}
