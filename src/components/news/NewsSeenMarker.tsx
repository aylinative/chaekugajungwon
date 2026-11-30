'use client'

import { useEffect } from 'react'
import { markNewsSeen } from '@/lib/newsSeen'

// 정원 소식 목록을 열면 '여기까지 봤음'을 이 기기에 남긴다 → 헤더 새 글 점이 꺼진다 (2026.12.01)
export default function NewsSeenMarker({ latestAt }: { latestAt: string | null }) {
  useEffect(() => {
    if (latestAt) markNewsSeen(latestAt)
  }, [latestAt])
  return null
}
