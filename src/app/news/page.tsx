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
//   탭: 전체/공지/책 소식/책육아. 모든 글이 같은 카드(2026.12.19 운영자 — 공지만 한 줄 목록이라 눈에 안 띄어 카드로 통일).
//   카드 썸네일은 첫 책 표지 1장(운영자 확정 A안) + '📚 책 N권', 책이 없으면 첫 사진. 고정 글이 먼저, 그다음 최신순.
//   한 번에 10개, 아래 '더 보기'로 10개씩 더(운영자 2026.12.01 — 길어지지 않게)
const PAGE_SIZE = 10
// '책육아' 탭을 닫는 시각(KST) — 이 시각부터는 책육아 글이 있어도 탭을 숨김(글은 '전체' 탭에 그대로)
const GUIDE_TAB_UNTIL = new Date('2027-01-06T00:00:00+09:00').getTime()
const guideTabOpen = (guideCount: number) => guideCount > 0 && Date.now() < GUIDE_TAB_UNTIL

export default async function NewsPage({ searchParams }: { searchParams: Promise<{ tab?: string; n?: string }> }) {
  const { tab: rawTab, n: rawN } = await searchParams
  const tab = TABS.some((t) => t.value === rawTab) ? (rawTab as NewsKind | 'all') : 'all'
  const shown = Math.min(Math.max(Math.ceil((Number(rawN) || PAGE_SIZE) / PAGE_SIZE) * PAGE_SIZE, PAGE_SIZE), 500)

  const supabase = await createServerSupabase()
  // 하나 더 받아서 '더 보기'가 필요한지 안다
  const [
    {
      data: { user },
    },
    rows,
    { count: guideCount },
  ] = await Promise.all([
    supabase.auth.getUser(),
    getNewsList(supabase, shown + 1, tab === 'all' ? undefined : [tab]),
    // 책육아 글이 하나도 없으면 '책육아' 탭을 숨긴다 — 첫 글이 올라오면 저절로 보임(2026.12.19 운영자)
    supabase.from('news_posts').select('id', { count: 'exact', head: true }).eq('kind', 'guide').is('hidden_at', null),
  ])
  const isOperator = user ? await getIsOperator(supabase, user.id) : false
  // '책육아' 탭: 보이는 책육아 글이 있고, 닫는 날 전까지만(2027.01.01 운영자 — 1월 6일부터 다시 닫음)
  const guideOpen = guideTabOpen(guideCount ?? 0)
  const tabs = TABS.filter((t) => t.value !== 'guide' || guideOpen || tab === 'guide')

  const cards = rows.slice(0, shown)
  const hasMore = rows.length > shown
  const latestAt = cards.reduce<string | null>((max, p) => (!max || p.publishedAt > max ? p.publishedAt : max), null)
  const moreHref = `/news?${tab === 'all' ? '' : `tab=${tab}&`}n=${shown + PAGE_SIZE}`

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
          {tabs.map((t) => (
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

        {cards.map((p) => (
          <NewsCard key={p.id} post={p} />
        ))}

        {hasMore && (
          <Link
            href={moreHref}
            scroll={false}
            className="flex min-h-11 items-center justify-center rounded-2xl bg-surface-muted text-sm text-text/60"
          >
            더 보기
          </Link>
        )}

        {cards.length === 0 && (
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
      {/* 썸네일 — 모든 글이 같은 자리·크기(글자 시작이 맞게): 첫 책 표지 → 첫 사진(잘라서) → 확성기 칸 */}
      {post.firstBook ? (
        <BookCover src={post.firstBook.cover} title={post.firstBook.title} size="sm" className="h-20 w-14 shrink-0 rounded" />
      ) : post.firstPhoto ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={post.firstPhoto} alt="" loading="lazy" className="h-20 w-14 shrink-0 rounded object-cover" />
      ) : (
        <span className="flex h-20 w-14 shrink-0 items-center justify-center rounded bg-surface-muted text-text/35" aria-hidden>
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
            <path d="M3 11v2a1 1 0 0 0 1 1h2l5 4V6L6 10H4a1 1 0 0 0-1 1z" />
            <path d="M15.5 8.5a5 5 0 0 1 0 7" />
            <path d="M18.5 5.5a9 9 0 0 1 0 13" />
          </svg>
        </span>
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
