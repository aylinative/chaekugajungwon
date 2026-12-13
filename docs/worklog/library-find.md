# 작업 기록 — 도서관 찾기 화면 (wt/library-find, 2026.12.11)

> 원래 화면 담당은 service-record 탭이지만, 운영자 요청(2026.12.11 "화면 만들기 진행해")으로 master에서 새 브랜치 wt/library-find를 만들어 진행.
> 작업지시서: ../data/도서관찾기_작업지시서.md (data 탭 폴더, 커밋 안 된 운영자 파일). 사이트 목록은 data 탭이 만든 src/data/librarySites.ts.

## 2026.12.11 — 책 상세 '📚 도서관에서 찾기'
→ CLAUDE.md 10.2절(책 페이지) 끝에 추가:
  ■ 도서관에서 찾기(2026.12): 책 정보 카드 오른쪽 칸 '책 정보 보기 ›' 다음 줄 '📚 도서관에서 찾기 ›'(components/book/LibraryFind — Provider + LibraryFindLink + LibraryFindHoldings).
    책육아정원은 '어느 지역 도서관에 있는지(소장)'까지만, 대출 가능·예약·상호대차는 도서관 사이트에서.
    - 지역 없음 → 지역 시트(LibraryRegionSheet: 서울·경기만, 나머지 15개 시·도 흐린 칩 + '다른 지역도 곧 오픈할게요' 토스트) → 고르면 그 클릭 안에서 바로 도서관 사이트 새 창.
      2단계 칩 옆 숫자 = 그 책의 시·군·구별 소장 도서관 수(1곳 이상만). 지역 있음 → 시트 없이 바로 이동. '지역 변경' → 시트만 닫고 소장 줄 갱신.
    - 이동(lib/libraryOpen): 도서관 사이트는 늘 기본 브라우저(외부)로 — 그 브라우저에 저장된 도서관 비밀번호·자동 로그인을 쓰게(12.13 운영자).
      POST(숨은 form target=_blank, action 쿼리 유지 — 금천 ?selfId=, 금천구·수원시) / GET / TEMPLATE(검색어가 경로·# 뒤) /
      폴백(검색 주소 없는 양평군 = 첫 화면 + 제목 복사 토스트, 복사는 execCommand 먼저 — clipboard API가 끝나지 않는 환경 있음). 검색어 = 제목에서 ':' 뒤·괄호 뺀 것.
    - 소장 줄은 표지 줄 아래 카드 전체 폭(오른쪽 칸은 360px에서 169px라 한 줄 불가 — 지시서 '링크 아래'에서 위치만 바꿈, 2026.12.11 실측):
      '동대문구 도서관 21곳에 있어요 · 지역 변경' / 0곳·실패는 '동대문구 · 지역 변경'(0곳이라고 말하지 않음 — 구판 가능성).
      ('교육청 도서관에서도 찾기 ›'는 12.13 운영자 결정으로 삭제 — 서울·경기 시·군·구 사이트만 연결.)
    - 출처: BookIntro 출처 줄에 ' · 소장 정보: 도서관 정보나루'(libraryCredit).
    - 지역 저장: 기기 localStorage 'bg_library_region'만(lib/libraryRegionStore, 서버·DB·프로필 저장 안 함, 저장 실패 시 이번 방문만). 1차 오픈 지역에 없는 값은 무시하고 다시 물음.
      로그아웃은 localStorage를 비우지 않아 그대로 남음. 마이페이지 설정 없음.
    - 안드로이드·브라우저 뒤로 가기 = 시트만 닫기: 시트를 열 때 Next의 history.state를 복사해 한 칸 추가(고유 id), popstate에서 닫음, 화면에서 닫으면 그 칸을 되돌림.
      시트 안 터치는 stopPropagation(포털이어도 BookSwipeNav로 올라가 책이 넘어가던 문제).
    - 소장 수 API GET /api/library-holdings?isbn=&sido=&area= → { count, areas }(lib/libraryHoldings): 서버가 books(book_key)에서 제목·작가를 읽어
      정보나루 srchBooks로 판본 묶기(제목 정리 + 첫 작가 이름 같을 때, 최대 5) → libSrchByBook(region 11|31) → libCode 중복 제거 → 주소의 시·군·구별 수.
      unstable_cache 7일(키 ISBN·시도, 'library-holdings-v3', 12.13 — 정보나루 하루 500건 한도(IP 미등록), 책 1권에 2~6번 호출, 책 페이지 하루 평균 56·최대 116회),
      캐시엔 계산 결과 { 지역: 곳 수 }만(안쪽 정보나루·Supabase fetch는 no-store — 원본 응답 약 100KB 저장 안 함), 실패는 캐시 안 함. 키 DATA4LIBRARY_KEY(서버 전용, Vercel에도 필요). 화면은 렌더 뒤 1회 호출, 5초 넘으면 숫자 없이.
    - 아이폰 앱(UA BookgardeningApp/iOS)은 진짜 사파리 앱으로(앱 안 브라우저 창은 저장된 로그인이 공유 안 돼서 안 씀, 12.13):
      ① 새 앱 = window.Capacitor.Plugins.ExternalBrowser.open({url}) — POST 지역은 https://bookgardening.co.kr/api/library-go?area=&q=, GET·폴백은 도서관 주소(폴백은 제목 복사도).
      ② 옛 앱(플러그인 없음) = GET·폴백은 새 창(앱이 사파리로 넘김), POST 지역은 폴백(첫 화면 새 창 + 제목 복사). ※ x-safari 이동은 12.14 삭제(맨 아래).
      /api/library-go: librarySites의 POST 설정으로 자동 제출되는 숨은 폼 HTML(검색어 100자·HTML 이스케이프, no-store·noindex). POST 아닌 지역은 첫 화면으로 302, 모르는 지역은 404 안내.
      /api는 유니버설 링크 제외 경로라 사파리에서 앱으로 되돌아오지 않음. 수원시 GET 전환은 안 함(POST 뒤 GET 주소는 manageCode가 빠져 새로 열면 0건).
      웹·안드로이드 동작은 그대로.
    - 지역 사이트 정본 = 구글 시트 '책육아정원 도서관 찾기 — 지역별 연결 링크'(N·O열 12.13 확인: 56곳 중 55곳 동작, 양평군만 폴백). 12.13 대조 결과 검색 주소·첫 화면 56곳 모두 코드와 같음.
      광명·광주·동두천은 결과가 페이지 안 작은 창(iframe)에 뜸 — 링크는 그대로.
    - GA: library_find_click {sido, area, mode: post|get|fallback}, library_region_select {sido, area}. 위치 정보 안 보냄.
    - 첫 로딩: 사이트 목록·시트는 화면이 뜬 뒤 따로 받음. /book 첫 로딩 JS gzip 262.0KB → 265.7KB(+3.7KB, next build --webpack + next start 실측).

## 확인한 것 (2026.12.11, 로컬 크롬)
- /book/9791158364519: 지역 없음 → 시트 → 서울(25개 구, 금천구 4·노원구 29…) → 금천구 → 새 창에 금천구 '감정 호텔' 28건 / 재방문은 시트 없이 바로 / 지역 변경 → 경기 수원시 → 시트만 닫히고 '수원시 도서관 25곳'
- 비활성 시·도 토스트, 폴백(광주시) 첫 화면 + 복사 토스트, 교육청 링크(경기도교육청 24건), 상품 바코드 책(돌잡이 명화) '동대문구 · 지역 변경', 13자리 아닌 ISBN API → count null
- 뒤로 가기: 시트 열기 +1칸, 바깥 누름·칩 선택·브라우저 뒤로 가기 모두 원래 칸으로, 책 화면 유지
- 320·360·430px: 링크·소장 줄·교육청 링크 모두 한 줄, 가로 넘침 없음 / tsc·eslint 통과 / Codex 지적 6건 모두 반영

## 남은 것 (운영자)
- [x] Vercel 환경변수 DATA4LIBRARY_KEY (이름 통일 2026.12.11) — 12.13 운영자 등록, 실서비스 소장 수 확인(금천구 4곳·수원시 25곳)
- [ ] 정보나루 일일 호출 한도·IP 등록 조건 확인(Vercel 고정 IP 없음) — 한도는 IP 미등록 시 하루 500건(12.13 운영자), 소장 캐시 7일로 대응. IP 등록은 미정
- [x] 개인정보처리방침 — 12.13 운영자: 고치지 않음(지역은 기기에만 저장 = 9조 '화면 설정을 기기에 저장'에 포함, 정보나루엔 ISBN·제목·지역만)
- [ ] [요청→store] iOS 앱에 ExternalBrowser 플러그인 추가(open({url}) → UIApplication.shared.open, 사파리 앱) + 심사. 사이트는 플러그인이 있으면 자동으로 씀.
      — 12.14: store 탭이 플러그인 추가, TestFlight 1.0.2(빌드 6) 올림. 실기기 확인·심사 남음
- [x] iOS 앱(7절) 실기기 확인 — 12.14 운영자, 앱 1.0.1에서 금천구·수원시가 사파리에서 제목 검색 결과로 열림 확인(library-go 새 창 방식). 1.0.2(플러그인)는 위 항목. ↓ 12.11 메모 — 12.13에 /api/library-go·x-safari·플러그인 방식으로 처리함. 코드로 본 판단: Capacitor allowNavigation 밖 도메인은 사파리로 나감 →
      GET·TEMPLATE·폴백은 사파리에서 결과가 열릴 것으로 예상. POST 2곳(금천·수원)은 사파리로 넘길 때 폼 본문이 빠질 수 있음
      (수원은 GET도 같은 결과라 iOS에선 GET으로 바꾸면 됨, 금천은 GET 무시 → 폴백 필요). 수정은 store 탭·운영자 승인 후.
- [ ] 실기기: 안드로이드 뒤로 가기·새 창, 아이폰 사파리 로그인 유지

## 2026.12.13 — 운영자 결정 반영 (교육청 링크 삭제 · 캐시 7일 · 시트 대조 · 아이폰 사파리)
- 교육청 링크 삭제: librarySites.ts의 EDU_OFFICE_SITES·hasEduOffice(생성 스크립트 scripts/library/build-sites.mjs도 함께 — 다시 생성해도 안 돌아오게, CSV의 교육청 수는 참고용으로 유지), LibraryFind의 링크·edu 이동, GA target:edu_office.
- 확인(로컬 크롬, /book/9791158364519): 웹 = 금천 POST 폼·수원 POST 폼·양평 첫 화면·광주 GET 결과 주소 / 아이폰 새 앱(플러그인 흉내) = 금천·수원 library-go, 양평 첫 화면, 강북 검색 주소 /
  옛 앱 iOS 17 = 금천 x-safari-https://…/api/library-go, 광주 새 창 / 옛 앱 iOS 16 = 수원 첫 화면 폴백. /api/library-go를 PC 크롬으로 직접 열어 금천·수원 '감정 호텔' 결과 화면까지 이동 확인.
  360·430px 소장 줄 한 줄·가로 넘침 없음, 교육청 문구 없음. tsc·eslint 통과.
- Codex 점검 3건 반영: ① 플러그인 실패 시 library-go를 새 창으로 열지 않고(우리 도메인이라 앱 안에서 열려 POST 본문이 빠질 수 있음) 도서관 첫 화면 + 제목 안내 토스트
  ② 플러그인은 https만 열어서 http 사이트(도봉구)는 옛 방식(새 창 → 앱이 사파리로) ③ 우리 DB에 없는 ISBN은 정보나루를 부르지 않음(빈 결과, 아무 ISBN으로 하루 한도를 쓰지 않게).

## 2026.12.14 — 아이폰 1.0.1 '인터넷 연결이 안 됨' 수정 (store 탭 요청)
- 경로: 옛 앱(플러그인 없음) + POST 지역(금천구·수원시) + iOS 17 이상 → window.location.href = 'x-safari-https://bookgardening.co.kr/api/library-go…'.
  원인(Capacitor WebViewDelegationHandler 코드 확인): decidePolicyFor가 그 주소의 host(bookgardening.co.kr)를 allowNavigation으로 보고 웹뷰 안 이동을 허용 →
  웹뷰가 x-safari-https 스킴을 못 열어 didFailProvisionalNavigation → errorPath(index.html, 오프라인 안내). GET 지역은 window.open → createWebViewWith → UIApplication.shared.open이라 정상.
- 수정: 옛 앱의 POST 지역은 폴백(도서관 첫 화면 새 창 + 제목 복사 토스트), x-safari 이동·iOS 버전 판단 삭제. 새 앱(ExternalBrowser 플러그인) 경로는 그대로.
- [x] 운영자: 배포 후 아이폰 1.0.1에서 금천구·수원시·GET 지역 눌러 오프라인 화면 안 뜨는지 확인 — 12.14 확인(아래 추가 수정 배포 후 '됐다').
- 12.14 추가(운영자 실기기: 금천·수원이 제목 없이 첫 화면, '제목을 복사했어요'도 안 보임 — 새 창이 바로 사파리로 넘어가 토스트는 뒤에 남은 앱에 뜸):
  옛 앱의 POST 지역은 /api/library-go?area=&q=를 새 창(window.open)으로. Capacitor createWebViewWith는 새 창 주소를 도메인과 상관없이 UIApplication.shared.open
  → 사파리에서 library-go가 POST 전송. /api는 유니버설 링크 제외라 앱으로 안 돌아옴. 플러그인 실패 시도 같은 새 창으로.
  (12.13 Codex의 '우리 도메인 새 창은 앱 안에서 열림' 지적은 Capacitor 코드상 틀렸음 — allowNavigation은 decidePolicyFor에만 적용)
