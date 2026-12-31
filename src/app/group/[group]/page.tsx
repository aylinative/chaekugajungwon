import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { createServerSupabase } from '@/lib/supabase-server'
import { RECOMMEND_GROUPS, AGE_LABEL_FULL } from '@/lib/groups'
import { getGroupCards, fetchOperatorTags, listGroupTopicPages } from '@/lib/feed'
import { groupDescription, groupJsonLd, jsonLdString, topPickTitles } from '@/lib/seo'

// 구조화 데이터·설명의 절대 주소용 (sitemap과 같은 값)
const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000'
import GroupBrowser from '@/components/feed/GroupBrowser'
import BottomTabBar from '@/components/BottomTabBar'
import ScrollTopOnEnter from '@/components/ScrollTopOnEnter'
import GroupTutorialSheet from '@/components/tutorial/GroupTutorialSheet'
import GroupHomeLink from '@/components/feed/GroupHomeLink'
import { cookies } from 'next/headers'
import { FEED_TOGGLE_COOKIES, toggleOn } from '@/lib/feedToggleCookies'

const BADGE_BY_VALUE: Record<string, string> = Object.fromEntries(
  RECOMMEND_GROUPS.map((g) => [g.value, g.selectedClass])
)
const EMOJI_BY_VALUE: Record<string, string> = Object.fromEntries(
  RECOMMEND_GROUPS.map((g) => [g.value, g.emoji])
)

export async function generateMetadata({
  params,
}: {
  params: Promise<{ group: string }>
}): Promise<Metadata> {
  const { group } = await params
  const g = RECOMMEND_GROUPS.find((x) => x.value === group)
  if (!g) return { title: '그림책 추천 | 책육아정원' }
  // 시기마다 다른 설명 + 책 수(공개 피드 캐시라 추가 DB 비용 거의 없음) — 2026.12.16 SEO
  const data = await getGroupCards(await createServerSupabase(), group)
  const title = `${g.label}(${AGE_LABEL_FULL[g.label] ?? ''}) 그림책 추천 | 책육아정원`
  const description = groupDescription(g.label, data?.cards.length ?? 0)
  return {
    title,
    description,
    alternates: { canonical: `/group/${g.value}` },
    openGraph: { title, description, url: `/group/${g.value}`, type: 'website' },
  }
}

export default async function GroupPage({
  params,
}: {
  params: Promise<{ group: string }>
}) {
  const { group } = await params
  const supabase = await createServerSupabase()

  const {
    data: { user },
  } = await supabase.auth.getUser()

  const data = await getGroupCards(supabase, group, user?.id)
  if (!data) notFound()
  // 요약 문단·인기 주제 링크(시기 × 주제 페이지로) — 검색엔진·AI가 읽는 서버 렌더 글 (2026.12.16 SEO 2번 묶음)
  const topicPages = (await listGroupTopicPages(group)).slice(0, 6)
  const picks = topPickTitles(data.cards, 2)
  const recordedCount = data.cards.filter((c) => !c.isCurated).length

  // 주제 필터 탭용 운영자 태그 + '내 기록 제외' 토글용 내가 기록한 책 id
  const [operatorTags, myPostRows, cookieStore] = await Promise.all([
    fetchOperatorTags(supabase),
    user
      ? supabase.from('posts').select('book_id').eq('user_id', user.id).is('hidden_at', null)
      : Promise.resolve({ data: null }),
    cookies(),
  ])
  const myBookIds = [
    ...new Set(
      ((myPostRows.data as { book_id: string }[] | null) ?? []).map((r) => r.book_id)
    ),
  ]

  return (
    <div className="flex min-h-screen flex-col bg-bg">
      <header className="sticky top-0 z-30 flex items-center gap-2 border-b border-black/5 bg-bg/90 px-4 pb-3 pt-safe-3 backdrop-blur">
        <GroupHomeLink />
        <span
          aria-label={data.label}
          className={`flex h-7 w-7 items-center justify-center rounded-full text-base ${
            BADGE_BY_VALUE[data.value] ?? 'bg-surface-muted'
          }`}
        >
          {EMOJI_BY_VALUE[data.value] ?? data.label}
        </span>
        <span className="text-base font-semibold text-text">{data.label}</span>
        <span className="text-xs text-text/50">{data.ageLabel}</span>
      </header>

      <main className="mx-auto w-full max-w-md flex-1 px-4 pb-10 pt-4">
        {/* 검색엔진·AI용 구조화 데이터 — 이 시기 추천 책 목록(추천순 앞 30권, lib/seo) */}
        {data.cards.length > 0 && (
          <script
            type="application/ld+json"
            dangerouslySetInnerHTML={{
              __html: jsonLdString(
                groupJsonLd({
                  url: `${SITE_URL}/group/${data.value}`,
                  label: data.label,
                  books: data.cards.map((c) => ({ url: `${SITE_URL}/book/${encodeURIComponent(c.isbn)}`, title: c.title })),
                }),
              ),
            }}
          />
        )}
        {data.cards.length > 0 && (
          <div className="mb-4 text-xs leading-relaxed text-text/60">
            <p>
              이 시기 전체 추천 그림책 {data.cards.length}권
              {recordedCount > 0 && <>(양육자 기록이 있는 책 {recordedCount}권)</>}이에요.
              {picks.length > 0 && <> 많이 꺼내 본 책은 {picks.map((t) => `『${t}』`).join(', ')}이에요.</>}
            </p>
            {topicPages.length > 0 && (
              <p className="mt-1 flex flex-wrap gap-x-2 gap-y-0.5">
                <span>많이 기록된 주제:</span>
                {topicPages.map((t) => (
                  <Link key={t.slug} href={`/group/${data.value}/${encodeURIComponent(t.slug)}`} className="underline">
                    #{t.name}
                  </Link>
                ))}
              </p>
            )}
          </div>
        )}
        {data.cards.length === 0 ? (
          <div className="flex flex-col items-center gap-3 py-20 text-center">
            <span className="text-3xl">🌱</span>
            <p className="text-sm text-text/60">
              이 시기에 추천된 그림책이 아직 없어요.
            </p>
            <Link
              href="/recommend/create"
              className="rounded-xl bg-main px-4 py-2 text-sm font-medium text-white"
            >
              기록하기
            </Link>
          </div>
        ) : (
          <GroupBrowser
            cards={data.cards}
            operatorTags={operatorTags}
            myBookIds={myBookIds}
            isLoggedIn={Boolean(user)}
            showBoardBook={data.value === 'seed' || data.value === 'sprout'}
            excludeMinePref={toggleOn(cookieStore.get(FEED_TOGGLE_COOKIES.excludeMine)?.value)}
          />
        )}
        {/* 첫 방문 튜토리얼 1/4 '더보기 화면' — 진행 중일 때만 아래쪽 종이(뒤 화면은 안 막음) */}
        <GroupTutorialSheet />
      </main>

      <BottomTabBar />
      {/* 새로 들어오면 맨 위부터(뒤로 가기는 보던 위치 그대로) */}
      <ScrollTopOnEnter />
    </div>
  )
}
