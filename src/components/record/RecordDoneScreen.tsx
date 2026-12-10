'use client'

import Link from 'next/link'

// 기록 저장 완료 화면 (2026.12.10, home-stats Step 3 — home-stats/WORK_ORDER.md 3장 ②, 시안 screens/02_record_done.png)
// 기록하기 화면(/recommend/create)이 저장 직후 폼 대신 그린다 — 새 주소를 만들지 않음.
// 순번은 저장 API가 저장 직후 계산(캐시 없음, 지운 기록 제외): 전체 N번째 · 내 기록 N번째(재독 포함).
// [내 기록 보기] = 방금 쓴 기록 상세(주 행동이라 올리브) / 홈으로 = 글자 링크. 애니메이션 없음.
export interface RecordDone {
  postId: string
  recordOrdinal: number
  myOrdinal: number
}

export default function RecordDoneScreen({ done }: { done: RecordDone }) {
  return (
    <main className="flex min-h-screen flex-col bg-bg px-6 pb-safe text-text">
      <div className="flex flex-1 flex-col items-center justify-center text-center">
        <span className="flex h-16 w-16 items-center justify-center rounded-full bg-[#E6EDE0]" aria-hidden>
          <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#3F4D36" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <path d="M5 12.5l4.5 4.5L19 7.5" />
          </svg>
        </span>
        <p className="mt-5 text-[15px] font-bold text-[#4F6B43]">기록을 남겼어요</p>
        <p className="mt-4 text-base font-semibold text-text/80">책육아정원의</p>
        <p className="mt-1 text-[40px] font-extrabold leading-tight text-[#2F3B26] tabular-nums">
          {done.recordOrdinal.toLocaleString('ko-KR')}번째
        </p>
        <p className="mt-1 text-base font-semibold text-text/80">기록이 되었어요</p>
        <p className="mt-4 break-keep text-sm leading-relaxed text-text/55">
          같은 시기 양육자가 책을 고를 때
          <br />이 기록이 도움이 돼요.
        </p>
        <p className="mt-5 rounded-xl bg-surface px-4 py-2 text-sm text-text/60 tabular-nums">
          내 기록 <b className="ml-1 font-bold text-[#2F3B26]">{done.myOrdinal.toLocaleString('ko-KR')}번째</b>
        </p>
      </div>
      <div className="flex flex-col items-center gap-3 pb-6">
        <Link
          href={`/posts/${done.postId}`}
          replace
          className="flex h-12 w-full max-w-md items-center justify-center rounded-2xl bg-main text-[15px] font-semibold text-white"
        >
          내 기록 보기
        </Link>
        <Link href="/" replace className="py-2 text-sm text-text/55">
          홈으로
        </Link>
      </div>
    </main>
  )
}
