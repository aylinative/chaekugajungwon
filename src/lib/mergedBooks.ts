// 통합한 책 — 옛 ISBN → 남긴 ISBN (2026.11.20~). 같은 책이 판·표기만 달라 따로 쌓였던 것을 하나로 합친 목록.
// 옛 ISBN은 책 검색(기록하기·담기 시트·검색 화면 공용 /api/books/search)에 나오지 않게 하고(헷갈림·같은 책 재생성 방지),
// 옛 판 바코드를 찍으면 남긴 책으로 찾아 준다. 통합은 data 탭이 DB에서 하고, 여기에 한 줄 추가한다.
// ※ 판형이 다른 책(보드북·양장 등)은 여기 넣지 않는다 — 검색에서 둘 다 보이고 판매지수순(lib/pictureBookRanking, 2026.11.25).
//   같은 책의 재출간(출판사·판형·크기 동일)은 검색이 알아서 최신 1권만 보여 준다.
export const MERGED_BOOKS: Record<string, string> = {
  // (비어 있음) 2026.11.25: 사과가 쿵 06090(보드북)→02344(양장) 통합 해제 — 예스24로 보니 판형이 다른 두 권이고
  // 보드북이 훨씬 많이 팔림. 기록은 data 탭이 보드북(06090)으로 옮김.
}

export function mergedTarget(isbn: string): string | undefined {
  return MERGED_BOOKS[isbn.replace(/[\s-]/g, '')]
}
