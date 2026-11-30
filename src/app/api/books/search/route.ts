import { NextRequest, NextResponse } from 'next/server';
import { searchCatalog } from '@/lib/bookSearch';

// 책 검색 — 응답 형태(items[])를 유지해 프론트·저장 로직은 무변경(어댑터 방식).
// 검색처(예스24·카카오)·재검색·재정렬은 lib/bookSearch (정원 소식과 공용, 2026.12.01 분리)
export async function GET(request: NextRequest) {
  const raw = request.nextUrl.searchParams.get('query') ?? '';
  const query = raw.replace(/\s+/g, ' ').trim();
  if (!query) {
    return NextResponse.json({ error: '검색어(query)가 필요합니다.' }, { status: 400 });
  }

  try {
    const items = await searchCatalog(query);
    return NextResponse.json({ items });
  } catch (error) {
    console.error('책 검색 API 호출 실패:', error);
    return NextResponse.json({ error: '책 검색 중 오류가 발생했습니다.' }, { status: 500 });
  }
}
