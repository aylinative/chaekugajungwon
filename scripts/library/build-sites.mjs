// 도서관 찾기 3-2 ⑥ — 조사 결과(data/library-survey-results.json)를 정리해
// data/library-sites-survey.csv(운영자 검토용)와 src/data/librarySites.ts(앱이 쓰는 목록)를 만든다.
// 실행: node scripts/library/build-sites.mjs
// ※ search는 '감정호텔'(또는 구름빵)로 실제 결과를 확인한 곳만. 나머지는 home만(폴백 — 첫 화면 + 제목 복사).
import fs from 'node:fs';
import { AREAS } from './areas.mjs';

const rows = JSON.parse(fs.readFileSync('data/library-survey-results.json', 'utf8'));

// 검색어가 주소 경로·# 뒤에 들어가는 사이트 → TEMPLATE({keyword} 자리에 encodeURIComponent(제목))
const TEMPLATES = {
  // 강북: 강북구립도서관 첫 화면 검색창과 같은 주소(전체 도서관). 옛 /gangbuk/…a_lib=MA는 한 곳만 검색됨(2026.12.11 브라우저 확인)
  '서울 강북구': 'https://www.gblib.or.kr/search/gate.do?a_lib=#a_qf=Z&a_lib=&a_q={keyword}',
  '서울 강서구': 'https://lib.gangseo.seoul.kr/KeywordSearchResult/{keyword}',
  '서울 구로구': 'https://lib.guro.go.kr/#/search/ex?all=1%7Ck%7Ca%7C{keyword}',
  '서울 노원구': 'https://www.nowonlib.kr/KeywordSearchResult/{keyword}',
  '서울 서초구': 'https://public.seocholib.or.kr/KeywordSearchResult/{keyword}',
  '경기 군포시': 'https://www.gunpolib.go.kr/#/search/si?all=1%7Ck%7Ca%7C{keyword}',
  '경기 시흥시': 'https://lib.siheung.go.kr/#/search/si?all=1%7Ck%7Ca%7C{keyword}',
  '경기 부천시': 'https://alpasq.bcl.go.kr/search/keyword/{keyword}',
  '경기 안산시': 'https://lib.ansan.go.kr/KeywordSearchResult/{keyword}',
};

// 교육청 소속 도서관은 구·시 통합검색에 안 나온다 → 교육청 통합검색을 보조 링크로 (2026.12.11 확인: '감정호텔' 결과 나옴)
const EDU_SITES = {
  서울: {
    name: '서울특별시교육청 통합도서관',
    home: 'https://lib.sen.go.kr/lib/index.do',
    search: { method: 'GET', action: 'https://lib.sen.go.kr/lib/intro/search/index.do', keywordField: 'search_text', extraFields: { menu_idx: '0', booktype: 'BOOKANDNONBOOK' } },
  },
  경기: {
    name: '경기도교육청 통합도서관',
    home: 'https://lib.goe.go.kr/lib/index.do',
    search: { method: 'GET', action: 'https://lib.goe.go.kr/lib/intro/search/index.do', keywordField: 'search_text', extraFields: { menu_idx: '0', booktype: 'BOOKANDNONBOOK' } },
  },
};
const EDU_DOMAIN = { 서울: /sen.go.kr$/, 경기: /^lib.goe.go.kr$/ };
const areaInfo = JSON.parse(fs.readFileSync('data/library-areas.json', 'utf8'));

// 사이트 자체 검색창과 똑같이 보내는 곳 — 수원시도서관 첫 화면 검색창(form seek)은 이 주소로 POST(2026.12.11 확인, GET과 응답 같음)
const POST_OVERRIDES = {
  '경기 수원시': { method: 'POST', action: 'https://mob.suwonlib.go.kr/search', keywordField: 'searchWord', extraFields: { login: 'N' } },
};

const sites = [];
for (const sido of ['서울', '경기']) {
  for (const area of AREAS[sido]) {
    const r = rows.find((x) => x.sido === sido && x.area === area);
    if (!r) throw new Error(`조사 결과 없음: ${sido} ${area}`);
    const key = `${sido} ${area}`;
    let search;
    if (r.verified && r.search) {
      if (TEMPLATES[key]) {
        search = { method: 'TEMPLATE', template: TEMPLATES[key] };
      } else if (POST_OVERRIDES[key]) {
        search = POST_OVERRIDES[key];
      } else if (r.search.method === 'POST') {
        // POST는 action의 쿼리(금천 selfId)를 주소에 그대로 둔다 — 본문으로 옮기면 확인된 요청과 달라짐
        search = { method: 'POST', action: r.search.action, keywordField: r.search.keywordField };
        if (Object.keys(r.search.extraFields ?? {}).length) search.extraFields = r.search.extraFields;
      } else {
        // GET은 action에 붙은 고정 쿼리를 extraFields로 옮겨 한 곳에서 관리
        const u = new URL(r.search.action);
        const extra = Object.fromEntries(u.searchParams);
        Object.assign(extra, r.search.extraFields ?? {});
        u.search = '';
        search = { method: r.search.method, action: u.href, keywordField: r.search.keywordField };
        if (Object.keys(extra).length) search.extraFields = extra;
      }
    }
    // 종로구는 정보나루 목록에 교육청 도서관만 있음(구립은 따로 조사) — 목록 기준으로 판단
    const eduCount = areaInfo.find((x) => x.sido === sido && x.area === area).domains
      .filter((d) => EDU_DOMAIN[sido].test(d.domain)).reduce((n, d) => n + d.count, 0);
    sites.push({ sido, area, name: r.name, home: r.home, ...(search ? { search } : {}), ...(eduCount ? { hasEduOffice: true } : {}), _r: r, _edu: eduCount });
  }
}

// CSV
const csvCell = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
const header = ['시도', '시군구', '사이트', '첫화면', '확인', '확인검색어', '본결과수', '방식', '검색주소', '검색어칸', '고정값', '다른사이트', '교육청도서관수', '교육청도서관', '메모'];
const lines = [header.join(',')];
for (const s of sites) {
  const r = s._r;
  lines.push([
    s.sido, s.area, s.name, s.home, s.search ? '확인' : '폴백(첫 화면)', r.verified_with, r.result_count_seen,
    s.search?.method ?? '', s.search?.template ?? s.search?.action ?? '', s.search?.keywordField ?? '',
    s.search?.extraFields ? JSON.stringify(s.search.extraFields) : '', r.multiple_sites, s._edu || '', r.edu_office_libs, r.notes,
  ].map(csvCell).join(','));
}
fs.writeFileSync('data/library-sites-survey.csv', '﻿' + lines.join('\r\n') + '\r\n');

// TS
const clean = sites.map(({ _r, _edu, ...s }) => s);
const ts = `// 도서관 찾기 — 지역(서울 25·경기 31)별 대표 통합 도서관 사이트 (2026.12.10 조사, scripts/library/build-sites.mjs가 생성)
// search는 '감정호텔' 검색으로 실제 결과를 확인한 곳만. 없으면 폴백(첫 화면 열기 + 제목 복사).
// 조사 원본·메모: data/library-sites-survey.csv — 손으로 고치지 말고 data/library-survey-results.json을 고친 뒤 다시 생성할 것.

export type LibrarySearch =
  | { method: 'GET'; action: string; keywordField: string; extraFields?: Record<string, string> }
  // POST는 action의 쿼리(예: 금천 ?selfId=1097)를 주소에 그대로 두고 keywordField·extraFields만 본문으로
  | { method: 'POST'; action: string; keywordField: string; extraFields?: Record<string, string> }
  // 검색어가 주소 경로나 # 뒤에 들어가는 사이트: {keyword} 자리에 encodeURIComponent(제목)
  | { method: 'TEMPLATE'; template: string }

export type LibrarySite = {
  sido: '서울' | '경기'
  area: string
  name: string
  home: string
  search?: LibrarySearch
  // 이 지역에 교육청 소속 도서관이 있음 → EDU_OFFICE_SITES[sido]를 보조 링크('교육청 도서관에서도 찾기')로
  hasEduOffice?: true
}

// 교육청 통합도서관 — 구·시 통합검색에 안 나오는 교육청 소속 도서관용
export const EDU_OFFICE_SITES: Record<'서울' | '경기', Omit<LibrarySite, 'sido' | 'area' | 'hasEduOffice'>> = ${JSON.stringify(EDU_SITES, null, 2)}

export const LIBRARY_SITES: LibrarySite[] = ${JSON.stringify(clean, null, 2)}
`;
fs.mkdirSync('src/data', { recursive: true });
fs.writeFileSync('src/data/librarySites.ts', ts);

const ok = sites.filter((s) => s.search);
const by = (m) => ok.filter((s) => s.search.method === m).length;
console.log(`교육청 도서관 있는 지역 ${sites.filter((x) => x._edu).length}곳`);
console.log(`전체 ${sites.length} / 확인 ${ok.length} (GET ${by('GET')}, POST ${by('POST')}, TEMPLATE ${by('TEMPLATE')}) / 폴백 ${sites.length - ok.length}: ${sites.filter((s) => !s.search).map((s) => s.area).join(', ')}`);
