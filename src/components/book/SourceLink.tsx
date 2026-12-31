'use client'

import type { ReactNode } from 'react'
import { isMobileDevice, toYes24Mobile } from '@/lib/yes24Mobile'

// '책 정보 보기' 외부 링크 (2027.01.01) — 서버가 그린 href는 저장된 주소 그대로(서버·브라우저 HTML이 같게),
// 휴대폰에서 누를 때만 예스24 PC 주소를 모바일 주소로 바꿔 새 창으로 연다(lib/yes24Mobile). PC·다른 출처 링크는 평소 그대로.
// 방식: 누르는 순간 a의 href만 모바일 주소로 바꾸고 브라우저의 기본 동작(target=_blank 새 창)에 맡긴다 — window.open은 noopener면 null을 돌려줘
// 막힘 판정이 안 되고(Codex), 아이폰 앱은 새 창을 사파리로 넘기므로 기본 동작이 가장 안전(5.2 ⚠️ x-safari 금지 규칙과 같은 이유로 주소 이동은 쓰지 않음).
export default function SourceLink({ href, className, children }: { href: string; className?: string; children: ReactNode }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className={className}
      onClick={(e) => {
        const mobile = toYes24Mobile(href)
        if (!mobile || !isMobileDevice()) return
        e.currentTarget.href = mobile // 기본 동작은 이 시점의 href로 연다. 꾹 눌러 복사·새 탭도 누른 뒤엔 모바일 주소
      }}
    >
      {children}
    </a>
  )
}
