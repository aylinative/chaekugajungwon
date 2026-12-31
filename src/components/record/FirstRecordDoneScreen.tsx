'use client'

import Link from 'next/link'
import BookCover from '@/components/BookCover'
import styles from './FirstRecordDone.module.css'

// 첫 기록 완료 화면 (2026.12.31, 튜토리얼_작업묶음/WORK_ORDER.md 4절 4 — 시안 source/R3.dc.html, screens/07)
// 저장 API가 돌려준 myOrdinal === 1일 때만 RecordDoneScreen 대신 그린다. 두 번째 기록부터는 기존 완료 화면.
// 일기 날짜가 있는 주(일~토)를 보여주고 그 날짜 칸에 방금 기록한 책 표지가 내려앉는다(동작 줄이기면 바로 놓인 상태).
// [내 캘린더에서 보기] → 마이페이지 캘린더를 그 달로(?calendar=YYYY-MM). 색·간격은 시안 값 그대로.
export interface FirstRecordDoneProps {
  recordOrdinal: number
  diaryDate: string // YYYY-MM-DD
  cover: string
  title: string
}

const DAY = 24 * 60 * 60 * 1000

export default function FirstRecordDoneScreen({ recordOrdinal, diaryDate, cover, title }: FirstRecordDoneProps) {
  // 날짜 계산은 UTC로(브라우저 시간대와 무관하게 YYYY-MM-DD 문자열 그대로)
  const base = new Date(`${diaryDate}T00:00:00Z`)
  const valid = !Number.isNaN(base.getTime())
  const target = valid ? base : new Date()
  const sunday = new Date(target.getTime() - target.getUTCDay() * DAY)
  const days = Array.from({ length: 7 }, (_, i) => new Date(sunday.getTime() + i * DAY))
  // 한 화면(390px)엔 5칸만 보인다(68px + 6px 간격) — 금·토 기록이면 그만큼 왼쪽으로 밀어 기록한 날이 항상 보이게(3번째 칸까지는 그대로)
  const shift = Math.max(0, target.getUTCDay() - 3) * 74
  const monthLabel = `${target.getUTCFullYear()}년 ${target.getUTCMonth() + 1}월`
  const calendarHref = `/mypage?calendar=${target.getUTCFullYear()}-${String(target.getUTCMonth() + 1).padStart(2, '0')}`

  return (
    <main className="relative flex min-h-screen flex-col overflow-x-hidden bg-[#EDF2E1] text-[#2F2922]" style={{ letterSpacing: '-0.02em', wordBreak: 'keep-all' }}>
      <div className="mx-auto flex w-full max-w-md flex-1 flex-col pb-safe">
        {/* 캘린더 카드 — 오른쪽으로 화면 밖까지 이어진다(시안: left 24, right -40) */}
        <div className="relative mt-[104px] h-[232px]" aria-hidden>
          <div
            className="absolute left-6 -right-10 overflow-hidden rounded-l-2xl bg-white"
            style={{ padding: '18px 18px 26px', boxShadow: '0 1px 2px rgba(47,69,38,.1), 0 14px 30px -12px rgba(47,69,38,.28)' }}
          >
            <p className="m-0 mb-[14px] text-base font-bold">{monthLabel}</p>
            <div className="grid gap-1.5 text-sm font-medium text-[#6A6154]" style={{ gridTemplateColumns: 'repeat(7, 68px)', marginLeft: -shift }}>
              {days.map((d) => {
                const isTarget = d.getTime() === target.getTime()
                return (
                  <span
                    key={d.toISOString()}
                    className={`relative box-border h-[116px] rounded-[10px] px-2.5 py-2 ${isTarget ? 'bg-[#F6DDB2] font-bold text-[#2F2922]' : 'bg-[#F7F3E9]'}`}
                  >
                    {d.getUTCDate()}
                    {isTarget && (
                      <span className={`${styles.land} absolute -left-[9px] top-6 block`}>
                        <span
                          className="block h-[115px] w-[86px] -rotate-[5deg] overflow-hidden rounded-[5px]"
                          style={{ boxShadow: '0 2px 3px rgba(63,45,20,.3), 0 12px 18px -6px rgba(63,45,20,.4)' }}
                        >
                          <BookCover src={cover} title={title} size="md" className="h-full w-full" />
                        </span>
                      </span>
                    )}
                  </span>
                )
              })}
            </div>
          </div>
        </div>

        <section className="px-6 pt-[14px]">
          <h1 className="m-0 text-[34px] font-extrabold" style={{ lineHeight: 1.24, letterSpacing: '-0.045em' }}>
            첫 기록이
            <br />
            캘린더에 놓였어요
          </h1>
          <p className="mt-[14px] text-base text-[#4B4A3B]" style={{ lineHeight: 1.6 }}>
            같은 시기 양육자가 책을 고를 때
            <br />이 기록이 도움이 돼요.
          </p>
          <p className="mt-[22px] border-t border-[#C9D6B5] pt-[18px] text-base text-[#4B4A3B] tabular-nums">
            책육아정원의 <b className="text-xl text-[#2F4526]">{recordOrdinal.toLocaleString('ko-KR')}번째</b> 기록이에요
          </p>
        </section>

        <nav aria-label="다음 할 일" className="mt-auto flex flex-col gap-1 px-6 pb-[34px] pt-8">
          <Link href={calendarHref} replace className="flex h-14 items-center justify-center rounded-xl bg-[#3F5A31] text-[17px] font-bold text-white">
            내 캘린더에서 보기
          </Link>
          <Link href="/" replace className="flex h-12 items-center justify-center text-base font-semibold text-[#3F5A31]">
            홈으로
          </Link>
        </nav>
      </div>
    </main>
  )
}
