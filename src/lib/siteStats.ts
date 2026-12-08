import { createClient } from '@supabase/supabase-js'
import { unstable_cache } from 'next/cache'

// 홈 숫자 띠용 사이트 집계 (2026.12.08, home-stats Step 1 — home-stats/WORK_ORDER.md 2장)
// - DB 함수 get_site_stats()(운영 DB 적용됨): 오늘 0시(KST) 전까지 = '어제까지'.
//   지운(숨긴) 기록 제외, 운영자·테스트 계정 포함(운영자 결정), 탈퇴 계정은 DB에서 삭제돼 자동 제외.
//   기록된 그림책 = 기록이 1개 이상인 책(큐레이션만 된 책 제외).
// - 하루 1회: 캐시 키에 오늘 날짜(KST)를 넣어 날짜가 바뀌면 새로 한 번 집계, 그날은 같은 값. 방문마다 세지 않음.
// - 실패하면 캐시하지 않고 null — 화면은 숫자 띠를 안 보여 줌(빈 자리도 차지하지 않음).
// ⚠️ 서버 전용.

export interface SiteStats {
  recordCount: number // 책육아 기록
  bookCount: number // 기록된 그림책
  memberCount: number // 함께하는 양육자(가입자) — 지금은 화면에 안 씀(500명 이상부터)
  weekRecordCount: number // 어제까지 최근 7일 새 기록 — 지금은 집계만
  asOf: string // 기준 시각(오늘 0시 KST, ISO)
}

interface RawStats {
  record_count: number
  book_count: number
  member_count: number
  week_record_count: number
  as_of: string
}

const DAY_SECONDS = 86400

// 캐시 함수 안에서는 쿠키를 쓸 수 없어 쿠키 없는 공개(anon) 클라이언트 — 함수는 anon에게 실행 권한이 있다
async function fetchSiteStats(): Promise<SiteStats> {
  const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
  const { data, error } = await supabase.rpc('get_site_stats')
  if (error || !data) throw error ?? new Error('get_site_stats: 빈 응답') // 던져서 실패를 캐시하지 않게
  const r = data as RawStats
  return {
    recordCount: Number(r.record_count) || 0,
    bookCount: Number(r.book_count) || 0,
    memberCount: Number(r.member_count) || 0,
    weekRecordCount: Number(r.week_record_count) || 0,
    asOf: r.as_of,
  }
}

const kstDate = () => new Date(Date.now() + 9 * 60 * 60 * 1000).toISOString().slice(0, 10)

export async function getSiteStats(): Promise<SiteStats | null> {
  try {
    return await unstable_cache(fetchSiteStats, ['site-stats', 'v1', kstDate()], { revalidate: DAY_SECONDS })()
  } catch (error) {
    console.error('getSiteStats error:', error)
    return null
  }
}
