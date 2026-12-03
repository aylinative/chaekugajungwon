# 외부 책·도서관 API 문서 모음

운영자가 받은 공식 문서(PDF·엑셀·캡처 등)를 아래 폴더에 넣는다. 인증키는 절대 넣지 않는다(키는 각 폴더의 `.env.local`과 Vercel 환경변수에만).

| 폴더 | API | 환경변수 | 쓰는 곳 |
|---|---|---|---|
| `national-library/` | 국립중앙도서관 — ISBN 서지정보(seoji)·소장자료 검색 | `NL_API_KEY` | 예스24에 없는 책 정보 받아오기(카카오 대체) |
| `data4library/` | 도서관 정보나루 — 소장 도서관·대출 가능 여부 | `DATA4LIBRARY_KEY` | 우리 동네 도서관(검토 중) |

## 책 정보 출처 순서 (2026.12.02 운영자 결정)
1. **예스24** (기본, 2026.11.25~)
2. **국립중앙도서관** — 예스24에서 0건·실패일 때. 지금 예스24 실패 시 쓰는 **카카오를 대체**한다.
3. (후속) 직접 입력 — 둘 다 없을 때

## 카카오(다음) 책 검색 API 종료 — 반드시 대체
- 공지: https://devtalk.kakao.com/t/daum-api-daum-search-api-new-usage-suspension-and-end-of-service/152877
- 대상: 책 검색(`dapi.kakao.com/v3/search/book`) 포함 Daum 검색 API 전체
- 신규 사용 중단 2027-01-02 00:00 / **서비스 종료 2027-04-02 00:00** — 그 전에 코드에서 카카오 책 검색 호출을 없애야 함
- 카카오 **로그인**은 별개(종료 대상 아님)
- 코드에서 카카오 책 검색을 쓰는 곳(2026.12.02 확인): `src/app/api/books/search/route.ts`(예스24 실패 시 대체), `src/lib/pictureBookRanking.ts`(카카오 결과 재정렬)
- DB: `books.source_url`이 카카오(search.daum.net) 링크인 옛 책은 종료 뒤 링크가 깨질 수 있음 → data 탭 '옛 카카오 책 예스24 순차 보정'(예스24에 없으면 국립중앙도서관)으로 정리

## 국립중앙도서관 시험 결과 (2026.12.02, data 탭)
- ISBN 서지정보 `https://www.nl.go.kr/seoji/SearchApi.do?cert_key=…&result_style=json&page_no=1&page_size=10&isbn=…` (또는 `&title=…`)
  - 『똥싼달』 9791196384500(예스24·카카오 0건) → **나옴**: 제목·저자('글: 삼형제 ;그림: 별나들')·출판사(이슈팩커)·출간 예정일 20180525
    ·표지 `TITLE_URL`(jpg)·책 소개 `BOOK_INTRODUCTION_URL`(txt 파일)·`FORM_DETAIL`='보드북'. 응답 0.1~0.5초.
  - 제목 검색도 됨. 『사과가 쿵』처럼 오래된 책은 표지·소개가 비어 있는 경우가 많음 → 표지 없으면 '제목 카드'.
  - 주의: 같은 ISBN에 판별 행이 여러 개 올 수 있음(EA_ISBN 13자리로 고를 것). 저자 표기는 '글: ;그림:' 형식이라 정리 필요.
- 소장자료 검색 `https://www.nl.go.kr/NL/search/openApi/search.do?key=…&apiType=json&srchTarget=total&kwd=…` — 국립중앙도서관 한 곳의 소장 정보(청구기호 등). 책 정보 보완용으론 서지정보 API가 맞음.

## 도서관 정보나루 (2026.12.01 시험: 키 승인 대기 — "API 활성화 상태가아닙니다")
- `libSrchByBook`(ISBN+지역코드 → 소장 도서관), `bookExist`(도서관코드+ISBN → 소장·대출 가능), `libSrch`(도서관 주소·홈페이지)
- 대출 신청·예약·상호대차(책바다)·도서관 로그인 연결 API는 없음 → 도서관 홈페이지·책바다 페이지로 연결만 가능
- 하루 500건 넘으면 서버 IP 등록 필요(Vercel은 고정 IP 없음 → 결과를 하루 저장해 재사용)
