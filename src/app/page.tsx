import { createServerSupabase } from '@/lib/supabase-server'
import { getFeedData } from '@/lib/feed'
import { getMonths } from '@/lib/age'
import { getGroupValueByMonths } from '@/lib/groups'
import FeedHeader from '@/components/FeedHeader'
import BottomTabBar from '@/components/BottomTabBar'
import TopicFilterBar from '@/components/feed/TopicFilterBar'
import OnboardingModal from '@/components/onboarding/OnboardingModal'
import { LoginPromptFromUrl } from '@/components/auth/LoginSheet'
import FeedSections from '@/components/feed/FeedSections'
import HomeNoticeStack, { type HomeNotice } from '@/components/HomeNoticeStack'
import { findTag, firstParam, parseTopicTags } from '@/lib/topicDisplay'
import { bookSourcePhase, nlSourcePhase } from '@/lib/bookSource'
import { getNewsHomeInfo } from '@/lib/news'
import { cookies } from 'next/headers'
import StatsBand from '@/components/home/StatsBand'
import VisitCounter from '@/components/home/VisitCounter'
import { getSiteStats } from '@/lib/siteStats'
import { FEED_TOGGLE_COOKIES, toggleOn } from '@/lib/feedToggleCookies'
import { CLOSED_NOTICES_COOKIE, STATS_BAND_MAX_VISIT, VISITS_COOKIE, kstToday, noticeId, parseClosedNotices, visitNumber } from '@/lib/homeStrip'
import type { Metadata } from 'next'

// 홈 canonical을 실서비스 도메인 루트로 고정 (베타 도메인 중복 색인 방지, 브랜드 검색 대응)
export const metadata: Metadata = {
  alternates: {
    canonical: '/',
    // 네이버 서치어드바이저 RSS 제출용 피드(app/rss.xml)
    types: { 'application/rss+xml': [{ url: '/rss.xml', title: '책육아정원 새 책육아 기록' }] },
  },
  // og:url — 네이버 '사이트 간단 체크' 항목. 홈에만(다른 화면이 홈 주소를 물려받지 않게)
  openGraph: {
    type: 'website',
    siteName: '책육아정원',
    title: '책육아정원',
    description:
      '우리 아이가 진짜 좋아한 그림책을 월령·연령별로 기록하고 아이가 좋아할 그림책을 추천받는 커뮤니티. 전집 말고 단행본 한 권도 충분한 책육아.',
    locale: 'ko_KR',
    url: '/',
    images: ['/icon-512.png'],
  },
}

export default async function Home({
  searchParams,
}: {
  searchParams: Promise<{ tag?: string | string[]; tags?: string | string[]; cat?: string | string[]; onboarding?: string; withdrawn?: string; login?: string; next?: string }>
}) {
  const { tag, tags: tagsParam, cat: catParam, onboarding, withdrawn, login, next } = await searchParams
  const cat = firstParam(catParam)
  // 주제 여러 개(?tags=a,b) + 옛 링크(?tag=) — 2026.12.04 조합 찾기
  const pickedTags = parseTopicTags(tagsParam, tag)
  // 개발 서버에서만: /?onboarding=preview 로 온보딩 팝업 미리보기 (운영에서는 무시)
  const previewOnboarding = process.env.NODE_ENV === 'development' && onboarding === 'preview'
  const supabase = await createServerSupabase()

  const {
    data: { user },
  } = await supabase.auth.getUser()

  // 로그인하지 않아도 홈 피드를 보여 준다 (2026.11.04 운영자 — 둘러보기는 로그인 없이, 기록·추천·저장·아이 기준 보기만 로그인).
  // 로그인한 사람만: 안내 팝업 판단(users.onboarded_at — 계정 단위 1회, 조회 실패 시 안전하게 미노출) + '우리 아이 시기 먼저'용 아이 시기
  let showOnboarding = false
  let needsFirstRecord = false
  let childGroups: string[] = []
  if (user) {
    const [{ data: me, error: meError }, { count: myPostCount }, { data: childRows }] = await Promise.all([
      supabase.from('users').select('onboarded_at').eq('id', user.id).maybeSingle(),
      supabase.from('posts').select('*', { count: 'exact', head: true }).eq('user_id', user.id),
      supabase.from('children').select('birth_date').eq('user_id', user.id).order('birth_date', { ascending: true }),
    ])
    showOnboarding = !meError && !(me as { onboarded_at: string | null } | null)?.onboarded_at
    // 첫 기록은 권유만 (11.4) — 기록 0건이면 안내 팝업의 버튼이 첫 기록 화면으로
    needsFirstRecord = (myPostCount ?? 0) === 0
    // 아이들 현재 시기 value (첫째=생일 오름차순 첫 아이, 중복 제거)
    childGroups = [
      ...new Set(
        ((childRows as { birth_date: string }[] | null) ?? []).map((c) => getGroupValueByMonths(getMonths(c.birth_date)))
      ),
    ]
  }

  // 정원 소식 진입점(헤더 새 글 점·홈 띠)은 피드와 같이 불러온다
  const [{ operatorTags, sections, myBookIds, availableTags, availableTagsNotMine }, news, cookieStore] = await Promise.all([
    getFeedData(supabase, { cat, tags: pickedTags }, user?.id),
    getNewsHomeInfo(supabase),
    cookies(),
  ])
  // 빈 결과 안내용 — 고른 주제 이름들(여러 개면 '친구·위로·공감'), 없으면 큰 분류
  const pickedNames = pickedTags.map((s) => findTag(s, operatorTags)?.name ?? s)
  const filterLabel = pickedNames.length > 0 ? pickedNames.join('·') : cat
  const hasAnyPost = sections.some((s) => s.cards.length > 0)
  const sourceNotice = bookSourcePhase()
  const nlNotice = nlSourcePhase() // 국립중앙도서관 전환 공지 — 시행 10일 전부터 (2026.12.02)
  // 홈 공지 묶음 순서: 책 정보 출처(약관) 공지 → 정원 소식 띠(운영자가 '홈 상단 띠'로 올린 글 하나)
  const homeNotices: HomeNotice[] = [
    ...(sourceNotice.phase === 'upcoming' ? [{ type: 'source' as const, source: 'yes24' as const, startLabel: sourceNotice.startLabel }] : []),
    ...(nlNotice.phase === 'upcoming' ? [{ type: 'source' as const, source: 'nl' as const, startLabel: nlNotice.startLabel }] : []),
    ...(news.strip ? [{ type: 'news' as const, id: news.strip.id, kind: news.strip.kind, title: news.strip.title }] : []),
  ]

  // 홈 상단 띠 자리는 하나 — 서버가 처음부터 정해서 그림(뜬 뒤 정하면 피드가 튐). 규칙: lib/homeStrip (2026.12.08 home-stats)
  //   ① 약관(출처) 공지가 열려 있으면 공지 띠(정원 소식과 함께 넘기기) ② 비로그인 1~3번째 방문이면 숫자 띠 ③ 그 밖은 정원 소식 띠 ④ 없으면 없음
  const closedNotices = new Set(parseClosedNotices(cookieStore.get(CLOSED_NOTICES_COOKIE)?.value))
  const openNotices = homeNotices.filter((n) => !closedNotices.has(noticeId(n)))
  const legalOpen = openNotices.some((n) => n.type === 'source')
  const today = kstToday()
  const visitNo = visitNumber(cookieStore.get(VISITS_COOKIE)?.value, today)
  const wantsStats = !legalOpen && !user && visitNo <= STATS_BAND_MAX_VISIT
  const siteStats = wantsStats ? await getSiteStats() : null // 하루 1회 캐시(lib/siteStats) — 실패하면 숫자 띠 없이 다음 순서로
  const topStrip = legalOpen
    ? ({ kind: 'notices', notices: openNotices } as const)
    : siteStats
      ? ({ kind: 'stats', stats: siteStats } as const)
      : openNotices.length > 0
        ? ({ kind: 'notices', notices: openNotices } as const)
        : null

  return (
    <div className="flex min-h-screen flex-col bg-bg">
      {/* 신규 가입자 온보딩 — 계정당 1회(users.onboarded_at). 새 기기에서도 재노출 안 됨 */}
      {user ? (
        <OnboardingModal
          show={showOnboarding || previewOnboarding}
          preview={previewOnboarding}
          firstRecord={needsFirstRecord}
        />
      ) : (
        // 첫 방문 게스트 — 이 기기에서 처음일 때 한 번 (홈에서만: 검색으로 들어온 책 페이지에 팝업을 띄우면
        // 구글 모바일 '방해되는 전면 팝업' 감점 대상이라)
        <OnboardingModal show preview={previewOnboarding} guest />
      )}
      {/* 로그인이 필요한 화면(기록하기·마이)에 바로 들어온 게스트: /?login=record&next=… → 로그인 시트 */}
      <LoginPromptFromUrl reason={login} next={next} />
      <FeedHeader isLoggedIn={Boolean(user)} latestNewsAt={news.latestAt} />
      {withdrawn === '1' && (
        <p className="mx-4 mt-3 rounded-xl bg-surface-muted px-4 py-2.5 text-center text-xs text-text/70">
          탈퇴가 완료됐어요. 그동안 함께해 주셔서 고마워요.
        </p>
      )}
      {/* 홈 상단 띠 자리(하나) — 약관 공지 > 비로그인 1~3번째 방문 숫자 띠 > 정원 소식 띠 (lib/homeStrip, 2026.12.08) */}
      {topStrip?.kind === 'stats' && (
        <StatsBand recordCount={topStrip.stats.recordCount} bookCount={topStrip.stats.bookCount} />
      )}
      {topStrip?.kind === 'notices' && <HomeNoticeStack notices={topStrip.notices} />}
      {!user && <VisitCounter today={today} />}
      <TopicFilterBar tags={operatorTags} value={{ cat, tags: pickedTags }} available={availableTags}
        availableNotMine={availableTagsNotMine}
        isLoggedIn={Boolean(user)}
        excludeMinePref={toggleOn(cookieStore.get(FEED_TOGGLE_COOKIES.excludeMine)?.value)}
      />

      <main className="flex-1 pb-4">
        {!hasAnyPost ? (
          <div className="flex flex-col items-center gap-3 px-6 py-20 text-center">
            <span className="text-3xl">🌱</span>
            <p className="text-sm text-text/60">
              {filterLabel
                ? pickedNames.length > 1
                  ? `'${filterLabel}' 주제를 모두 가진 그림책은 아직 없어요. 주제를 하나 빼 보세요.`
                  : `'${filterLabel}' 주제의 추천이 아직 없어요.`
                : '아직 추천된 그림책이 없어요. 첫 기록을 남겨보세요!'}
            </p>
            <a
              href="/recommend/create"
              className="rounded-xl bg-main px-4 py-2 text-sm font-medium text-white"
            >
              기록하기
            </a>
          </div>
        ) : (
          <FeedSections
            sections={sections}
            childGroups={childGroups}
            myBookIds={myBookIds}
            isLoggedIn={Boolean(user)}
            hideEmpty={pickedTags.length > 0}
            filter={{ cat, tags: pickedTags }}
            togglePrefs={{
              byChild: toggleOn(cookieStore.get(FEED_TOGGLE_COOKIES.byChild)?.value),
              excludeMine: toggleOn(cookieStore.get(FEED_TOGGLE_COOKIES.excludeMine)?.value),
            }}
          />
        )}
      </main>

      <BottomTabBar />
    </div>
  )
}
