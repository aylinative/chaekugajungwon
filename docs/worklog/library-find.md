# 작업 기록 — 도서관 찾기 화면 (wt/library-find, 2026.12.11)

> 원래 화면 담당은 service-record 탭이지만, 운영자 요청(2026.12.11 "화면 만들기 진행해")으로 master에서 새 브랜치 wt/library-find를 만들어 진행.
> 작업지시서: ../data/도서관찾기_작업지시서.md (data 탭 폴더, 커밋 안 된 운영자 파일). 사이트 목록은 data 탭이 만든 src/data/librarySites.ts.

## 2026.12.11 — 책 상세 '📚 도서관에서 찾기'
→ CLAUDE.md 10.2절(책 페이지) 끝에 추가:
  ■ 도서관에서 찾기(2026.12): 책 정보 카드 오른쪽 칸 '책 정보 보기 ›' 다음 줄 '📚 도서관에서 찾기 ›'(components/book/LibraryFind — Provider + LibraryFindLink + LibraryFindHoldings).
    책육아정원은 '어느 지역 도서관에 있는지(소장)'까지만, 대출 가능·예약·상호대차는 도서관 사이트에서.
    - 지역 없음 → 지역 시트(LibraryRegionSheet: 서울·경기만, 나머지 15개 시·도 흐린 칩 + '다른 지역도 곧 오픈할게요' 토스트) → 고르면 그 클릭 안에서 바로 도서관 사이트 새 창.
      2단계 칩 옆 숫자 = 그 책의 시·군·구별 소장 도서관 수(1곳 이상만). 지역 있음 → 시트 없이 바로 이동. '지역 변경' → 시트만 닫고 소장 줄 갱신.
    - 이동(lib/libraryOpen): POST(숨은 form target=_blank, action 쿼리 유지 — 금천 ?selfId=) / GET / TEMPLATE(검색어가 경로·# 뒤) /
      폴백(확인 못 한 광주시·양평군 = 첫 화면 + 제목 복사 토스트, 복사는 execCommand 먼저 — clipboard API가 끝나지 않는 환경 있음). 검색어 = 제목에서 ':' 뒤·괄호 뺀 것.
    - 소장 줄·교육청 링크는 표지 줄 아래 카드 전체 폭(오른쪽 칸은 360px에서 169px라 한 줄 불가 — 지시서 '링크 아래'에서 위치만 바꿈, 2026.12.11 실측):
      '동대문구 도서관 21곳에 있어요 · 지역 변경' / 0곳·실패는 '동대문구 · 지역 변경'(0곳이라고 말하지 않음 — 구판 가능성) /
      교육청 도서관이 있는 25개 지역은 '교육청 도서관에서도 찾기 ›'(서울시·경기도교육청 통합도서관, 운영자 '모두 커버' 요청).
    - 출처: BookIntro 출처 줄에 ' · 소장 정보: 도서관 정보나루'(libraryCredit).
    - 지역 저장: 기기 localStorage 'bg_library_region'만(lib/libraryRegionStore, 서버·DB·프로필 저장 안 함, 저장 실패 시 이번 방문만). 1차 오픈 지역에 없는 값은 무시하고 다시 물음.
      로그아웃은 localStorage를 비우지 않아 그대로 남음. 마이페이지 설정 없음.
    - 안드로이드·브라우저 뒤로 가기 = 시트만 닫기: 시트를 열 때 Next의 history.state를 복사해 한 칸 추가(고유 id), popstate에서 닫음, 화면에서 닫으면 그 칸을 되돌림.
      시트 안 터치는 stopPropagation(포털이어도 BookSwipeNav로 올라가 책이 넘어가던 문제).
    - 소장 수 API GET /api/library-holdings?isbn=&sido=&area= → { count, areas }(lib/libraryHoldings): 서버가 books(book_key)에서 제목·작가를 읽어
      정보나루 srchBooks로 판본 묶기(제목 정리 + 첫 작가 이름 같을 때, 최대 5) → libSrchByBook(region 11|31) → libCode 중복 제거 → 주소의 시·군·구별 수.
      unstable_cache 하루(키 ISBN·시도, 'library-holdings-v2'), 실패는 캐시 안 함. 키 DATA4LIBRARY_KEY(서버 전용, Vercel에도 필요). 화면은 렌더 뒤 1회 호출, 5초 넘으면 숫자 없이.
    - GA: library_find_click {sido, area, mode: post|get|fallback(+ target:edu_office)}, library_region_select {sido, area}. 위치 정보 안 보냄.
    - 첫 로딩: 사이트 목록·시트는 화면이 뜬 뒤 따로 받음. /book 첫 로딩 JS gzip 262.0KB → 265.7KB(+3.7KB, next build --webpack + next start 실측).

## 확인한 것 (2026.12.11, 로컬 크롬)
- /book/9791158364519: 지역 없음 → 시트 → 서울(25개 구, 금천구 4·노원구 29…) → 금천구 → 새 창에 금천구 '감정 호텔' 28건 / 재방문은 시트 없이 바로 / 지역 변경 → 경기 수원시 → 시트만 닫히고 '수원시 도서관 25곳'
- 비활성 시·도 토스트, 폴백(광주시) 첫 화면 + 복사 토스트, 교육청 링크(경기도교육청 24건), 상품 바코드 책(돌잡이 명화) '동대문구 · 지역 변경', 13자리 아닌 ISBN API → count null
- 뒤로 가기: 시트 열기 +1칸, 바깥 누름·칩 선택·브라우저 뒤로 가기 모두 원래 칸으로, 책 화면 유지
- 320·360·430px: 링크·소장 줄·교육청 링크 모두 한 줄, 가로 넘침 없음 / tsc·eslint 통과 / Codex 지적 6건 모두 반영

## 남은 것 (운영자)
- [ ] Vercel 환경변수 DATA4LIBRARY_KEY (이름 통일 2026.12.11) — 없으면 소장 줄은 지역명만
- [ ] 정보나루 일일 호출 한도·IP 등록 조건 확인(Vercel 고정 IP 없음)
- [ ] 개인정보처리방침 문구(작업지시서 6절) — 미반영, 운영자 문구 확정 후
- [ ] iOS 앱(7절) 실기기 확인 전 출시 금지. 코드로 본 판단: Capacitor allowNavigation 밖 도메인은 사파리로 나감 →
      GET·TEMPLATE·폴백은 사파리에서 결과가 열릴 것으로 예상. POST 2곳(금천·수원)은 사파리로 넘길 때 폼 본문이 빠질 수 있음
      (수원은 GET도 같은 결과라 iOS에선 GET으로 바꾸면 됨, 금천은 GET 무시 → 폴백 필요). 수정은 store 탭·운영자 승인 후.
- [ ] 실기기: 안드로이드 뒤로 가기·새 창, 아이폰 사파리 로그인 유지
