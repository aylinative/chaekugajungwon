import Link from 'next/link'
import LoginButton from '@/components/auth/LoginButton'
import NewsHeaderLink from '@/components/news/NewsHeaderLink'
import StatsIconButton from '@/components/home/StatsIconButton'

// 홈 피드 상단 고정 헤더: 로고 + (로그인 안 했으면 로그인 버튼) + 정원 소식(확성기·새 글 점) + 어제까지 기록(하루 숫자 배너, showStats) + 검색 아이콘
export default function FeedHeader({
  isLoggedIn = true,
  latestNewsAt = null,
  showStats = false,
}: {
  isLoggedIn?: boolean
  latestNewsAt?: string | null // 정원 소식 가장 최근 글 시각 — 새 글 점
  showStats?: boolean // 어제까지 기록 아이콘(하루 숫자 배너가 날아 들어가는 곳, 누르면 다시 보기)
}) {
  return (
    <header className="sticky top-0 z-30 flex items-center justify-between border-b border-black/5 bg-bg/90 px-4 pb-3 pt-safe-3 backdrop-blur">
      <Link href="/" className="flex items-center gap-1.5">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/logo-mark.png" alt="책육아정원 로고" width={24} height={24} className="h-6 w-6" />
        <span className="text-base font-bold text-main">책육아정원</span>
      </Link>
      <div className="flex items-center gap-2">
        {!isLoggedIn && <LoginButton />}
        <NewsHeaderLink latestAt={latestNewsAt} />
        {showStats && <StatsIconButton />}
        <Link href="/search" aria-label="검색" data-tour="search" className="p-1 text-text/60">
          <svg
            width="22"
            height="22"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <circle cx="11" cy="11" r="7" />
            <line x1="21" y1="21" x2="16.65" y2="16.65" />
          </svg>
        </Link>
      </div>
    </header>
  )
}
