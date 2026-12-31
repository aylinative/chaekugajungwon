// 예스24 PC 상품 주소 → 모바일 주소 (2027.01.01, data 탭 요청)
// 휴대폰에서 PC 주소(www.yes24.com/product/goods/{번호})를 열면 PC 페이지(452KB·스크립트 60개)를 다 받은 뒤에야 예스24가 모바일로 다시 보내 느리다.
// 저장된 주소(books.source_url)는 그대로 두고, 휴대폰에서 '책 정보 보기'를 누를 때만 m.yes24.com/goods/detail/{번호}로 바꿔 연다.
// 그 모양이 아닌 주소(국립중앙도서관·카카오·예스24 다른 경로)는 null → 원래 주소 그대로.
const YES24_PC = /^https?:\/\/(?:www\.)?yes24\.com\/product\/goods\/(\d+)(?:[/?#].*)?$/i

export function toYes24Mobile(url: string | null | undefined): string | null {
  const m = url?.match(YES24_PC)
  return m ? `https://m.yes24.com/goods/detail/${m[1]}` : null
}

// 휴대폰·태블릿 판별(브라우저에서만) — 아이폰·안드로이드·우리 앱·앱 안 브라우저 모두 UA에 들어 있음. 아이패드 사파리는 맥 UA + 터치
export function isMobileDevice(): boolean {
  if (typeof navigator === 'undefined') return false
  const ua = navigator.userAgent
  return /iPhone|iPad|iPod|Android/i.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)
}
