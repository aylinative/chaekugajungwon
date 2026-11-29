'use client'

// 홈·시기 더보기 공용 작은 토글 — 홈은 토글 2개 + 정렬이 한 줄에 들어가야 해서(360px 폰) 글자·크기를 줄였다 (2026.11.30)
export default function FeedToggle({
  label,
  on,
  onClick,
}: {
  label: string
  on: boolean
  onClick: () => void
}) {
  return (
    <button type="button" role="switch" aria-checked={on} onClick={onClick} className="flex shrink-0 items-center gap-1.5 max-[359px]:gap-1">
      <span className={`whitespace-nowrap text-[11px] font-medium max-[359px]:text-[10px] ${on ? 'text-main' : 'text-text/50'}`}>{label}</span>
      <span
        className={`relative inline-flex h-4 w-7 shrink-0 items-center max-[359px]:w-6 rounded-full transition-colors ${
          on ? 'bg-main' : 'bg-surface-muted'
        }`}
      >
        <span
          className={`inline-block h-3 w-3 rounded-full bg-white shadow transition-transform ${
            on ? 'translate-x-[14px] max-[359px]:translate-x-[10px]' : 'translate-x-0.5'
          }`}
        />
      </span>
    </button>
  )
}
