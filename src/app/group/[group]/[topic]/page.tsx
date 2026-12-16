import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { createServerSupabase } from '@/lib/supabase-server'
import { RECOMMEND_GROUPS, AGE_LABEL_FULL } from '@/lib/groups'
import { getGroupTopicCards, listGroupTopicPages } from '@/lib/feed'
import {
  groupJsonLd,
  groupTopicDescription,
  groupTopicTitle,
  jsonLdString,
  topPickTitles,
} from '@/lib/seo'
import BookGrid from '@/components/feed/BookGrid'
import BottomTabBar from '@/components/BottomTabBar'
import ScrollTopOnEnter from '@/components/ScrollTopOnEnter'

// 시기 × 주제 조합 페이지 (SEO 2번 묶음, 2026.12.16 운영자) — 예: /group/sprout/animal-home
// '돌아기 동물 그림책'처럼 시기+주제로 묻는 검색·AI 질문에 맞는 서버 렌더 목록. 책이 3권 미만이면 페이지 없음(lib/feed TOPIC_PAGE_MIN_BOOKS).
// 화면에서 주제를 고르는 건 시기 더보기(/group/[group]?tags=)가 담당 — 여긴 검색 유입용 고정 목록.
const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000'

export async function generateMetadata({
  params,
}: {
  params: Promise<{ group: string; topic: string }>
}): Promise<Metadata> {
  const { group, topic } = await params
  const data = await getGroupTopicCards(await createServerSupabase(), group, decodeURIComponent(topic))
  if (!data) return { title: '그림책 추천 | 책육아정원' }
  const title = `${groupTopicTitle(data.page.label, data.page.name)} | 책육아정원`
  const description = groupTopicDescription(data.page.label, data.page.name, data.cards.length, topPickTitles(data.cards))
  const path = `/group/${group}/${encodeURIComponent(data.page.slug)}`
  return {
    title,
    description,
    alternates: { canonical: path },
    openGraph: { title, description, url: path, type: 'website' },
  }
}

export default async function GroupTopicPage({
  params,
}: {
  params: Promise<{ group: string; topic: string }>
}) {
  const { group, topic } = await params
  const supabase = await createServerSupabase()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  const data = await getGroupTopicCards(supabase, group, decodeURIComponent(topic), user?.id)
  if (!data) notFound()

  const { page, cards } = data
  const g = RECOMMEND_GROUPS.find((x) => x.value === group)!
  const picks = topPickTitles(cards, 2)
  // '기록한' 책 수는 기록 있는 책만 — 큐레이션 책(운영자 등록, 기록 없음)은 빼고 셈(Codex 지적: 문구가 사실과 맞게)
  const recordedCount = cards.filter((c) => !c.isCurated).length
  // 같은 시기의 다른 인기 주제 — 서로 이어 주는 링크(검색엔진이 다른 조합 페이지도 찾게)
  const related = (await listGroupTopicPages(group)).filter((p) => p.slug !== page.slug).slice(0, 8)

  return (
    <div className="flex min-h-screen flex-col bg-bg">
      <header className="sticky top-0 z-30 flex items-center gap-2 border-b border-black/5 bg-bg/90 px-4 pb-3 pt-safe-3 backdrop-blur">
        <Link href={`/group/${group}`} className="text-sm text-main">
          ‹ {g.label}
        </Link>
        <span className="text-base font-semibold text-text">#{page.name}</span>
        <span className="text-xs text-text/50">{data.ageLabel}</span>
      </header>

      <main className="mx-auto w-full max-w-md flex-1 px-4 pb-10 pt-4">
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: jsonLdString(
              groupJsonLd({
                url: `${SITE_URL}/group/${group}/${encodeURIComponent(page.slug)}`,
                label: g.label,
                name: groupTopicTitle(g.label, page.name),
                books: cards.map((c) => ({ url: `${SITE_URL}/book/${encodeURIComponent(c.isbn)}`, title: c.title })),
              }),
            ),
          }}
        />
        {/* 요약 — 실제 기록에서 나온 사실만, 검색 결과·AI 답변이 인용하기 좋게 */}
        <h1 className="text-base font-semibold text-text">{groupTopicTitle(g.label, page.name)}</h1>
        <p className="mt-1 mb-4 text-xs leading-relaxed text-text/60">
          {g.label === '어른' ? '어른도 함께' : `${AGE_LABEL_FULL[g.label]} 아이와`} 읽기 좋은 {page.name} 그림책{' '}
          {cards.length}권{recordedCount > 0 && <>(양육자 기록이 있는 책 {recordedCount}권)</>}이에요.
          {picks.length > 0 && <> 많이 꺼내 본 책은 {picks.map((t) => `『${t}』`).join(', ')}이에요.</>}
        </p>

        <BookGrid cards={cards} showBoardBook={group === 'seed' || group === 'sprout'} />

        <div className="mt-8 border-t border-black/5 pt-4">
          <Link href={`/group/${group}`} className="text-sm text-main">
            {g.label}({AGE_LABEL_FULL[g.label]}) 그림책 전체 보기 ›
          </Link>
          {related.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-x-3 gap-y-1 text-xs text-text/60">
              <span>같은 시기 다른 주제:</span>
              {related.map((r) => (
                <Link key={r.slug} href={`/group/${group}/${encodeURIComponent(r.slug)}`} className="underline">
                  #{r.name}
                </Link>
              ))}
            </div>
          )}
        </div>
      </main>

      <BottomTabBar />
      <ScrollTopOnEnter />
    </div>
  )
}
