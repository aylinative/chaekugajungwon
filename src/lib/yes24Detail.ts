// 예스24 책 한 권 정보(ISBN13) — 표지·소개가 비어 있는 책을 채우는 안전장치용 (2026.12.08)
// - 기록·담기가 성공한 뒤 lib/bookUpsert fillMissingBookInfo가 이 값으로 DB를 채운다(표지 없이 들어온 책 대비).
//   (큐레이션 책도 표지·소개를 DB에 저장 — 운영자 정정 2026.12.08. 화면용 하루 캐시는 두지 않음)
// - 실패·없음은 null.
// ⚠️ 서버 전용(예스24 키). 클라이언트에서 import하지 말 것.

export interface Yes24BookDetail {
  cover: string | null
  description: string | null
  link: string | null
  isOutOfPrint: boolean
  isBoardBook: boolean
}

const YES24_DETAIL = 'https://apis.yes24.com/v1/goods/itemDetail'
const DAY_SECONDS = 86400

// 소개 HTML → 평문 (lib/bookSearch와 같은 규칙)
function plainText(html: string | null | undefined): string {
  return (html ?? '')
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim()
}

export async function getYes24Detail(isbn13: string | null | undefined): Promise<Yes24BookDetail | null> {
  const isbn = (isbn13 ?? '').replace(/[^0-9]/g, '')
  const key = process.env.YES24_API_KEY
  if (isbn.length !== 13 || !key) return null
  const url = new URL(YES24_DETAIL)
  url.searchParams.set('searchType', 'ISBN13')
  url.searchParams.set('query', isbn)
  url.searchParams.set('detail', 'Y')
  try {
    const res = await fetch(url.toString(), {
      headers: { 'X-Api-Key': key },
      next: { revalidate: DAY_SECONDS },
      signal: AbortSignal.timeout(3000),
    })
    const data = (await res.json().catch(() => null)) as {
      success?: boolean
      data?: {
        items?: {
          title?: string | null
          cover?: string | null
          link?: string | null
          itemStatus?: string | null
          itemFormat?: string | null
          contentDetail?: { bookIntroduction?: string | null } | null
        }[]
      } | null
    } | null
    const it = data?.success ? data.data?.items?.[0] : undefined
    if (!it) return null
    const description = plainText(it.contentDetail?.bookIntroduction)
    return {
      cover: it.cover || null,
      description: description || null,
      link: it.link || null,
      isOutOfPrint: /절판|품절/.test(it.itemStatus ?? ''),
      isBoardBook: it.itemFormat === '보드북' || /보드\s?북/.test(it.title ?? ''),
    }
  } catch {
    return null
  }
}
