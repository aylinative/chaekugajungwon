import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { createServerSupabase } from '@/lib/supabase-server'
import { RECOMMEND_GROUPS, AGE_LABEL_FULL } from '@/lib/groups'
import { getGroupCards, fetchOperatorTags } from '@/lib/feed'
import GroupBrowser from '@/components/feed/GroupBrowser'
import BottomTabBar from '@/components/BottomTabBar'
import ScrollTopOnEnter from '@/components/ScrollTopOnEnter'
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
  return {
    title: `${g.label}(${AGE_LABEL_FULL[g.label] ?? ''}) 그림책 추천 | 책육아정원`,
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
      </main>

      <BottomTabBar />
      {/* 새로 들어오면 맨 위부터(뒤로 가기는 보던 위치 그대로) */}
      <ScrollTopOnEnter />
    </div>
  )
}
