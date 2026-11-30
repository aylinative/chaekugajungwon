import { NEWS_KIND_LABEL, type NewsKind } from '@/lib/newsShared'

// 정원 소식 분류 배지 — 시안 색(docs/news-board/README '배지') (2026.12.01)
const STYLE: Record<NewsKind, string> = {
  notice: 'bg-[#EFE8DD] text-[#4A4238]',
  book: 'bg-[#E6EDE0] text-[#3F4D36]',
  guide: 'bg-[#FBE6D8] text-[#8A3F14]',
}

export default function NewsBadge({ kind, className = '' }: { kind: NewsKind; className?: string }) {
  return (
    <span className={`inline-block shrink-0 rounded-md px-1.5 py-0.5 text-[11px] font-bold ${STYLE[kind]} ${className}`}>
      {NEWS_KIND_LABEL[kind]}
    </span>
  )
}
