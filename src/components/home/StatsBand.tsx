// 홈 한 줄 숫자 띠 (2026.12.08, home-stats Step 2 — home-stats/WORK_ORDER.md 3장 ①)
// 비로그인 1~3번째 방문에만(자리 규칙 lib/homeStrip). 서버가 최종 숫자로 바로 그림 — 올라가는 애니메이션 없음, 닫기 버튼 없음.
// '어제까지 책육아 기록 578개 · 그림책 493권' — 숫자만 굵게, 고정폭 숫자. 좁은 폭(379px 이하)에서는 '어제까지'를 빼서 한 줄 유지.
// 색: 시안 #E6EDE0(정원 소식 '책 소식' 배지와 같은 연초록) — 정보 띠라 올리브(주 행동 전용, 14.7)는 쓰지 않음.
export default function StatsBand({ recordCount, bookCount }: { recordCount: number; bookCount: number }) {
  const num = 'text-[15px] font-extrabold text-[#2F3B26]'
  return (
    <p className="mx-4 mt-3 flex h-11 items-center gap-1.5 overflow-hidden whitespace-nowrap rounded-xl bg-[#E6EDE0] px-3.5 text-[13px] text-[#3F4D36] tabular-nums">
      <span className="max-[379px]:hidden">어제까지</span>
      <span>
        책육아 기록 <b className={num}>{recordCount.toLocaleString('ko-KR')}</b>개
      </span>
      <span aria-hidden className="text-[#8FA084]">
        ·
      </span>
      <span>
        그림책 <b className={num}>{bookCount.toLocaleString('ko-KR')}</b>권
      </span>
    </p>
  )
}
