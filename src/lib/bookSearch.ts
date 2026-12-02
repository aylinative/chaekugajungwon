import { rerankBooks, type BookItem } from '@/lib/pictureBookRanking';
import { isNlSwitched, isYes24Active } from '@/lib/bookSource';
import { mergedTarget, MERGED_BOOKS } from '@/lib/mergedBooks';

// 책 검색 공용 (서버 전용) — /api/books/search와 정원 소식(이벤트 페이지 책 찾기)이 같이 쓴다. (2026.12.01 라우트에서 분리)
// 2026.11.17: 예스24 Open API 전환 준비. YES24_START_AT 이후 예스24, 그 전엔 카카오(lib/bookSource).
//   예스24가 점검·장애·한도 초과·응답 지연(3초)이면 그 요청은 카카오로 대신한다.
//   실패가 나면 이 서버 인스턴스는 잠시(5분, 한도 초과는 30초) 예스24를 건너뛴다.
// 2026.12.02: 2순위를 카카오 → 국립중앙도서관으로(NL_START_AT, 2027-01-02 — 카카오 책 검색 신규 사용 중단).
//   전환 후: 예스24가 0건이거나 실패하면 국립중앙도서관. 카카오 책 검색은 부르지 않는다.
// ⚠️ 서버 전용. 클라이언트에서 import하지 말 것(예스24·국립중앙도서관 키 노출 방지).
// ---------- 공통 ----------

// "ISBN10 ISBN13" 문자열에서 ISBN13(13자리) 우선 추출, 없으면 첫 토큰 fallback
function pickIsbn13(isbn: string): string {
  const tokens = (isbn ?? '').split(/\s+/).filter(Boolean);
  return (
    tokens.find((t) => t.replace(/[^0-9Xx]/g, '').length === 13) ?? tokens[0] ?? ''
  );
}

// 바코드/ISBN 문자열 판별: 하이픈·공백 제거 후 10자리(끝 X 허용) 또는 13자리 숫자
export function looksLikeIsbn(q: string): boolean {
  const s = q.replace(/[\s-]/g, '');
  return /^\d{9}[\dXx]$/.test(s) || /^\d{13}$/.test(s);
}

// '제목 1 - 부제', '제목 (양장)', '제목 2권' → '제목'
function simplifyTitle(q: string): string {
  return q
    .replace(/\s+[-–:]\s+.*$/, '') // ' - 부제', ' : 부제'
    .replace(/[([{].*?[)\]}]/g, ' ') // 괄호 안
    .replace(/\s*(제?\s*\d+\s*(권|편|부)?|[ⅠⅡⅢⅣⅤ])\s*$/, '') // 끝의 권 번호
    .replace(/\s+/g, ' ')
    .trim();
}

const hasBoardBookInTitle = (title: string) => /보드\s?북/.test(title);

// ---------- 카카오 Daum 책 검색 (https://dapi.kakao.com/v3/search/book) ----------

interface KakaoBook {
  title: string;
  contents: string;
  url: string;
  isbn: string; // "ISBN10 ISBN13" 공백 구분 (한쪽만 있을 수 있음)
  datetime: string; // ISO8601, 예: "2019-03-20T00:00:00.000+09:00"
  authors: string[];
  publisher: string;
  thumbnail: string;
  status: string; // "정상판매" / "품절" / "절판" / "주문판매" / "" 등
}

const KAKAO_ENDPOINT = 'https://dapi.kakao.com/v3/search/book';
const PAGE_SIZE = 30; // 카테고리 필터가 없어 넉넉히 받아 재정렬로 상위 노출

async function searchKakao(query: string, isIsbn: boolean): Promise<BookItem[]> {
  const key = process.env.KAKAO_CLIENT_ID; // 카카오 REST 키 (KakaoAK 헤더용)
  if (!key) throw new Error('카카오 REST 키가 설정되지 않았습니다.');
  const url = new URL(KAKAO_ENDPOINT);
  url.searchParams.set('query', query);
  url.searchParams.set('size', String(PAGE_SIZE));
  url.searchParams.set('sort', 'accuracy');
  if (isIsbn) url.searchParams.set('target', 'isbn');

  const res = await fetch(url.toString(), {
    headers: { Authorization: `KakaoAK ${key}` },
  });
  if (!res.ok) throw new Error(`카카오 책 검색 API 오류: ${res.status}`);
  const data: { documents?: KakaoBook[] } = await res.json();
  return (data.documents ?? []).map((d) => ({
    title: d.title,
    author: (d.authors ?? []).join(', '), // 카카오는 배열 → join
    publisher: d.publisher,
    pubDate: (d.datetime ?? '').slice(0, 10), // ISO8601 → YYYY-MM-DD
    cover: d.thumbnail ?? '',
    link: d.url,
    isbn13: pickIsbn13(d.isbn),
    isOutOfPrint: /절판|품절/.test(d.status ?? ''),
    description: d.contents ?? '',
    isBoardBook: hasBoardBookInTitle(d.title ?? ''),
    source: 'kakao' as const,
  }));
}

// ---------- 예스24 Open API (https://developers.yes24.com/docs) ----------
// 인증: X-Api-Key 헤더. 검색 /v1/goods/itemList(분야는 ALL·BOOK·FOREIGN… 만 — 유아 등 세부 분류 불가),
// ISBN13 상세 /v1/goods/itemDetail. detail=Y여야 판형(itemFormat)이 온다.

interface Yes24Item {
  title: string;
  author: string | null;
  goodsType: string | null; // '도서' / '외서' / 'eBook' / 음반 등
  adultYn: string | null;
  publisher: string | null;
  isbn13: string | null;
  publishDate: string | null; // '20220730' (문서 예시는 '2013-12-24')
  itemStatus: string | null; // '판매중' / '예약판매' / '품절' / '절판' …
  itemFormat: string | null; // '보드북' / '양장' / null …
  salePoint: number | null; // 예스24 판매지수 — 같은 제목 다른 판 정렬 (2026.11.25)
  width: number | null; // 판형 크기(mm) — 같은 판 판정용
  length: number | null;
  cover: string | null;
  link: string | null;
  contentDetail: { bookIntroduction: string | null } | null;
}

interface Yes24Response {
  success: boolean;
  errorCode: string | null;
  data: { items?: Yes24Item[] } | null;
}

const YES24_BASE = 'https://apis.yes24.com/v1/goods';
const YES24_TIMEOUT_MS = 3000;
const BOOK_GOODS_TYPES = new Set(['도서', '국내도서', '외서']); // eBook·음반·DVD·굿즈 제외
let yes24SkipUntil = 0; // 실패 후 잠시 건너뛰기 (이 서버 인스턴스 안에서만)

class Yes24Error extends Error {
  constructor(message: string, readonly rateLimited = false) {
    super(message);
  }
}

// 소개 HTML(<b>, <br>, &amp; …) → 평문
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
    .trim();
}

// '20220730' 또는 '2022-07-30' → '2022-07-30' (그 외는 빈 값 — books.published_date DATE 검증)
function toIsoDate(d: string | null | undefined): string {
  const s = (d ?? '').trim();
  if (/^\d{8}$/.test(s)) return `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}`;
  return /^\d{4}-\d{2}-\d{2}/.test(s) ? s.slice(0, 10) : '';
}

async function callYes24(path: string, params: Record<string, string>): Promise<Yes24Item[]> {
  const url = new URL(`${YES24_BASE}/${path}`);
  Object.entries(params).forEach(([k, v]) => url.searchParams.set(k, v));
  let res: Response;
  try {
    res = await fetch(url.toString(), {
      headers: { 'X-Api-Key': process.env.YES24_API_KEY ?? '' },
      signal: AbortSignal.timeout(YES24_TIMEOUT_MS),
    });
  } catch (e) {
    throw new Yes24Error(`예스24 응답 없음: ${e instanceof Error ? e.message : e}`);
  }
  const data: Yes24Response | null = await res.json().catch(() => null);
  if (res.ok && data?.success) return data.data?.items ?? [];
  // 결과 없음(검색어·ISBN에 맞는 책 없음)은 실패가 아니다
  if (data?.errorCode === 'SEARCH_001' || data?.errorCode === 'GOODS_002') return [];
  throw new Yes24Error(`예스24 오류: ${res.status} ${data?.errorCode ?? ''}`, res.status === 429);
}

async function searchYes24(query: string, isIsbn: boolean): Promise<BookItem[]> {
  const isbn = query.replace(/[\s-]/g, '');
  const items =
    isIsbn && /^\d{13}$/.test(isbn)
      ? await callYes24('itemDetail', { searchType: 'ISBN13', query: isbn, detail: 'Y' })
      : await callYes24('itemList', {
          query: isIsbn ? isbn : query,
          category: 'ALL', // BOOK·FOREIGN을 따로 부르면 호출이 두 배 — 한 번에 받고 아래에서 거른다
          pageSize: String(PAGE_SIZE),
          detail: 'Y',
        });
  return items
    .filter(
      (it) =>
        it.isbn13 && // ISBN 없는 묶음·굿즈 제외
        it.adultYn !== 'Y' &&
        (!it.goodsType || BOOK_GOODS_TYPES.has(it.goodsType))
    )
    .map((it) => ({
      title: it.title,
      author: it.author ?? '',
      publisher: it.publisher ?? '',
      pubDate: toIsoDate(it.publishDate),
      cover: it.cover ?? '',
      link: it.link ?? '',
      isbn13: it.isbn13 ?? '',
      isOutOfPrint: /절판|품절/.test(it.itemStatus ?? ''),
      description: plainText(it.contentDetail?.bookIntroduction),
      // 판형 '보드북'은 믿을 수 있으나 빠진 책이 많다(실측 8권 중 3권) → 체크박스는 '미리 켜기'만
      isBoardBook: it.itemFormat === '보드북' || hasBoardBookInTitle(it.title),
      source: 'yes24' as const,
      salePoint: it.salePoint ?? 0,
      // 출판사+판형+크기가 같으면 같은 표지(재출간) — lib/pictureBookRanking 같은 제목 정리
      // 판형·크기가 모두 비어 있으면 같은 판인지 알 수 없으니 합치지 않는다(ISBN으로 각자 남김)
      editionKey:
        !it.itemFormat && !it.width && !it.length
          ? `isbn:${it.isbn13}`
          : [it.publisher ?? '', it.itemFormat ?? '', `${it.width ?? ''}x${it.length ?? ''}`].join('|'),
    }));
}

// ---------- 국립중앙도서관 ISBN 서지정보 (https://www.nl.go.kr/seoji/SearchApi.do) ----------
// 예스24에 없는 책(소규모 출판사 보드북 등)을 채운다. 오래된 책은 표지·소개가 비어 있는 경우가 많다(→ 제목 카드).
// 같은 ISBN에 판별 행이 여러 개 올 수 있어 EA_ISBN 13자리가 맞는 줄만 쓰고, 세트(EA_ISBN 없음)는 뺀다.

interface NlDoc {
  TITLE: string;
  AUTHOR: string; // '글: 삼형제 ;그림: 별나들', '저자 : 박지윤'
  PUBLISHER: string;
  PUBLISH_PREDATE: string; // 'YYYYMMDD' (출간 예정일)
  REAL_PUBLISH_DATE: string;
  TITLE_URL: string; // 표지 jpg (빈 값 가능, http://)
  BOOK_INTRODUCTION_URL: string; // 책 소개 txt (빈 값 가능)
  EA_ISBN: string;
  FORM_DETAIL: string; // '보드북' 등
  BOOK_SIZE: string; // '150*150'
}

const NL_ENDPOINT = 'https://www.nl.go.kr/seoji/SearchApi.do';
const NL_TIMEOUT_MS = 4000;
const NL_INTRO_TIMEOUT_MS = 2000;
const NL_INTRO_MAX = 10; // 소개 txt는 한 권마다 따로 받아야 해서 앞쪽 10권만

// '글: 삼형제 ;그림: 별나들' → '삼형제, 별나들'
function nlAuthor(raw: string): string {
  const names = (raw ?? '')
    .split(/[;,]/)
    .map((part) => part.replace(/^[^:：]*[:：]\s*/, '').trim())
    .filter(Boolean);
  return [...new Set(names)].join(', ');
}

const httpsUrl = (u: string) => (u ?? '').trim().replace(/^http:\/\//i, 'https://');

// 소개 txt — 대부분 UTF-8, 아니면 EUC-KR로 읽는다. 실패하면 빈 값
async function nlIntro(url: string): Promise<string> {
  if (!url) return '';
  try {
    const res = await fetch(httpsUrl(url), { signal: AbortSignal.timeout(NL_INTRO_TIMEOUT_MS) });
    if (!res.ok) return '';
    const buf = new Uint8Array(await res.arrayBuffer());
    let text: string;
    try {
      text = new TextDecoder('utf-8', { fatal: true }).decode(buf);
    } catch {
      text = new TextDecoder('euc-kr').decode(buf);
    }
    return text.replace(/\s+/g, ' ').trim();
  } catch {
    return '';
  }
}

async function searchNl(query: string, isIsbn: boolean): Promise<BookItem[]> {
  const key = process.env.NL_API_KEY;
  if (!key) throw new Error('국립중앙도서관 키(NL_API_KEY)가 설정되지 않았습니다.');
  const isbn = query.replace(/[\s-]/g, '');
  const url = new URL(NL_ENDPOINT);
  url.searchParams.set('cert_key', key);
  url.searchParams.set('result_style', 'json');
  url.searchParams.set('page_no', '1');
  url.searchParams.set('page_size', String(PAGE_SIZE));
  if (isIsbn) url.searchParams.set('isbn', isbn);
  else url.searchParams.set('title', query);

  const res = await fetch(url.toString(), { signal: AbortSignal.timeout(NL_TIMEOUT_MS) });
  if (!res.ok) throw new Error(`국립중앙도서관 검색 오류: ${res.status}`);
  const data: { docs?: NlDoc[]; RESULT?: string; ERR_CODE?: string; ERR_MESSAGE?: string } | null = await res
    .json()
    .catch(() => null);
  // 인증키 오류·요청 제한 등은 HTTP 200에 오류 표시로 올 수 있다 — docs 목록이 없으면 오류로 본다(결과 없음은 빈 목록)
  if (!data || !Array.isArray(data.docs) || /error/i.test(data.RESULT ?? '')) {
    throw new Error(`국립중앙도서관 응답 오류: ${data?.ERR_CODE ?? ''} ${data?.ERR_MESSAGE ?? ''}`.trim());
  }

  const seen = new Set<string>();
  const docs = data.docs.filter((d) => {
    const ea = (d.EA_ISBN ?? '').replace(/[^0-9Xx]/g, '');
    if (ea.length !== 13 || seen.has(ea)) return false; // 세트·ISBN 없는 줄 제외, 같은 ISBN은 첫 줄만
    if (isIsbn && isbn.length === 13 && ea !== isbn) return false; // ISBN 검색은 그 ISBN 줄만
    seen.add(ea);
    return true;
  });
  const intros = await Promise.all(
    docs.map((d, i) => (i < NL_INTRO_MAX ? nlIntro(d.BOOK_INTRODUCTION_URL) : Promise.resolve('')))
  );
  return docs.map((d, i) => {
    const ea = d.EA_ISBN.replace(/[^0-9Xx]/g, '');
    const form = (d.FORM_DETAIL ?? '').trim();
    const size = (d.BOOK_SIZE ?? '').trim();
    return {
      title: (d.TITLE ?? '').trim(),
      author: nlAuthor(d.AUTHOR),
      publisher: (d.PUBLISHER ?? '').trim(),
      pubDate: toIsoDate(d.REAL_PUBLISH_DATE) || toIsoDate(d.PUBLISH_PREDATE),
      cover: httpsUrl(d.TITLE_URL),
      link: `https://www.nl.go.kr/NL/contents/search.do?kwd=${ea}`, // 국립중앙도서관 검색 결과(그 책)
      isbn13: ea,
      isOutOfPrint: false, // 판매 상태 정보 없음
      description: intros[i],
      isBoardBook: form === '보드북' || hasBoardBookInTitle(d.TITLE ?? ''),
      source: 'nl' as const,
      // 예스24와 같은 규칙 — 출판사+판형+크기가 같으면 같은 판, 판형·크기가 모두 비면 합치지 않음
      editionKey: !form && !size ? `isbn:${ea}` : [d.PUBLISHER ?? '', form, size].join('|'),
    };
  });
}

// 예스24 결과에 검색어가 제목에 든 책이 하나도 없는지 — 그러면 국립중앙도서관도 찾아 덧붙인다.
// 예: 『똥싼달』은 예스24에 없는데 제목 검색엔 '똥 싼 바지' 같은 다른 책이 와서 '0건'이 아니다 (2026.12.02)
const squash = (s: string) => (s ?? '').replace(/\s+/g, '').toLowerCase();
function missesTitle(items: BookItem[], query: string): boolean {
  const q = squash(query);
  return q.length > 0 && !items.some((it) => squash(it.title).includes(q));
}

// 예스24 우선. 2순위: 전환 전(NL_START_AT 전) = 예스24 실패 시 카카오 /
// 전환 후 = 예스24 0건·실패 시 국립중앙도서관, 제목 검색에서 예스24에 그 제목이 없으면 국립중앙도서관 결과를 뒤에 덧붙임
async function searchBooks(query: string, isIsbn: boolean): Promise<BookItem[]> {
  const switched = isNlSwitched();
  let yes24Failed = false;
  if (isYes24Active() && Date.now() >= yes24SkipUntil) {
    try {
      const items = await searchYes24(query, isIsbn);
      if (!switched) return items;
      if (items.length > 0 && (isIsbn || !missesTitle(items, query))) return items;
      if (items.length > 0) {
        const extra = await searchNl(query, false).catch((e) => {
          console.error('국립중앙도서관 덧붙이기 실패(예스24 결과만):', e);
          return [] as BookItem[];
        });
        const have = new Set(items.map((it) => it.isbn13));
        return [...items, ...extra.filter((it) => !have.has(it.isbn13))];
      }
    } catch (e) {
      const rateLimited = e instanceof Yes24Error && e.rateLimited;
      yes24SkipUntil = Date.now() + (rateLimited ? 30_000 : 5 * 60_000);
      yes24Failed = true;
      console.error('예스24 검색 실패 → 2순위로 대신:', e);
    }
  } else {
    yes24Failed = true; // 예스24를 쓰지 않거나 잠시 건너뛰는 중
  }
  // 예스24를 기다리는 사이 전환 시각이 지났을 수 있어 다시 확인 — 전환 뒤엔 카카오 책 검색을 부르지 않는다
  if (!isNlSwitched()) return searchKakao(query, isIsbn);
  try {
    return await searchNl(query, isIsbn);
  } catch (e) {
    console.error('국립중앙도서관 검색 실패:', e);
    if (yes24Failed) throw e; // 둘 다 안 되면 오류(검색 화면이 '다시 시도' 안내)
    return []; // 예스24는 정상 0건 — 결과 없음으로
  }
}

// 검색 전체 흐름 — ISBN이면 ISBN 검색, 아니면 통합(제목+저자) 검색 + 0건이면 권 번호·부제 떼고 재검색 + 재정렬
export async function searchCatalog(rawQuery: string): Promise<BookItem[]> {
  const query = rawQuery.replace(/\s+/g, ' ').trim();
  if (!query) return [];
  // 바코드 스캔 등 ISBN 문자열이면 ISBN 검색, 그 외에는 통합(제목+저자) 검색.
  const isIsbn = looksLikeIsbn(query);
  // 통합한 책의 옛 판 ISBN(바코드)이면 남긴 책으로 찾는다 (lib/mergedBooks)
  let mapped = await searchBooks((isIsbn && mergedTarget(query)) || query, isIsbn);
  // 결과가 없으면 권 번호·부제를 떼고 한 번 더 (2026.11.03 제보: 서점 표기 '방귀 요정 뿡뿌 1 - 복수의 독방귀'는
  // 카카오 제목 '방귀 요정 뿡뿌'와 달라 0건이었다)
  if (!isIsbn && mapped.length === 0) {
    const simpler = simplifyTitle(query);
    if (simpler && simpler !== query) mapped = await searchBooks(simpler, false);
  }

  // ISBN 정확검색은 단건 정확이라 재정렬 불필요. 제목/키워드 검색만 재정렬.
  // 통합해서 지운 옛 판은 결과에서 뺀다 — 같은 책이 두 번 보이거나 옛 판으로 새로 기록되지 않게
  mapped = mapped.filter((b) => !(b.isbn13 && MERGED_BOOKS[b.isbn13]));
  return isIsbn ? mapped : rerankBooks(mapped, query);
}
