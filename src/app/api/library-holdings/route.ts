import { NextResponse } from 'next/server'
import { getLibraryCounts } from '@/lib/libraryHoldings'
import { isOpenRegion } from '@/lib/libraryRegion'

// GET /api/library-holdings?isbn=&sido=서울&area=금천구
// → { count: 그 지역 소장 도서관 수 | null, areas: { 시·군·구: 수 } } — 지역 시트 칩 옆 숫자에도 쓴다.
// 제목·작가는 서버가 books에서 읽는다(요청값 안 받음). ISBN이 13자리가 아니거나 조회 실패면 { count: null }.
export async function GET(req: Request) {
  const sp = new URL(req.url).searchParams
  const isbn = (sp.get('isbn') ?? '').replace(/[-\s]/g, '')
  const region = { sido: sp.get('sido'), area: sp.get('area') }
  if (!/^\d{13}$/.test(isbn) || !isOpenRegion(region)) return NextResponse.json({ count: null, areas: {} })
  try {
    const areas = await getLibraryCounts(isbn, region.sido)
    return NextResponse.json(
      { count: areas[region.area] ?? 0, areas },
      { headers: { 'Cache-Control': 'private, max-age=3600' } }
    )
  } catch (e) {
    console.error('[library-holdings]', e instanceof Error ? e.message : e)
    return NextResponse.json({ count: null, areas: {} })
  }
}
