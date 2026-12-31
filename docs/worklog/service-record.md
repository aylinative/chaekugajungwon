# 작업 기록 — service-record

CLAUDE.md에 넣을 내용을 여기에 적는다. 형식·규칙: docs/WORKTREE_RULES.md 4번.
master에 합칠 때 CLAUDE.md로 옮기고, 옮긴 항목에는 (반영됨 커밋번호)를 붙인다.

## 2026.11.17 — 아이와 읽고 싶은 책: 기록 없는 책도 담기
→ CLAUDE.md 11.3절('아이와 읽고 싶은 책' 설명 아래)에 추가:
  ※ 기록 없는 책도 담기(2026.11.17): 제목 줄 오른쪽 (+) → '읽고 싶은 책 담기' 시트(화면 높이 92% 바텀시트,
    components/mypage/WishAddSheet.tsx). 기록하기와 같은 책 검색(0.3초 자동 검색·한 글자 제목·바코드 카메라).
    결과마다 [담기] → 담음 ✓ / 이미 기록한 책은 '읽은 책'(담기 불가). 여러 권 연달아 담기, 닫으면 책장 새로 불러옴.
    바코드는 자동으로 담지 않고 결과를 보여 확인 후 담기(잘못 읽힘 대비).
  API POST /api/bookmarks {book}: 책 찾기/만들기(lib/bookUpsert.ts findOrCreateBook — book_key=ISBN13→링크→제목,
    기록 저장과 같은 규칙, UNIQUE 충돌 시 재조회) → 이미 기록(숨김 제외)이면 409 → bookmarks upsert.
    누가 나중에 그 책을 기록하면 같은 books 행에 붙어 내 목록 → 책 페이지에서 기록이 보인다. 기록하면 자동으로 목록에서 빠짐(기존).
  기록 0건 책은 홈 피드·sitemap·검색 '기록 있는 책'에 나오지 않는다(셋 다 posts 존재 조건). 책 페이지는 열림.
→ CLAUDE.md 12장 '검색' ② 항목에 추가:
  '아직 기록이 없는 책' 카드에 [🔖 담기](같은 API). 비로그인은 로그인 시트('bookmark').

## 2026.11.17 — 책 정보 검색처 예스24 전환 준비 (전환일 스위치, 아직 꺼짐)
→ CLAUDE.md 13.1절을 '책 검색 API — 카카오 → 예스24 전환(2026.11)'으로 갱신, 아래 추가:
  ■ 스위치: 환경변수 YES24_START_AT(예: 2026-11-25T00:00:00+09:00) + YES24_API_KEY (lib/bookSource.ts).
    값이 없거나 그 전이면 카카오(지금과 같음). 그 시각부터 새 검색은 예스24, 실패(응답 없음 3초·5xx·429·SEARCH_002)면
    그 요청은 카카오로 대신하고 이 서버 인스턴스는 5분(한도 초과는 30초) 예스24를 건너뜀. 점검 때도 검색은 끊기지 않음.
  ■ 예스24 API: X-Api-Key 헤더, 검색 /v1/goods/itemList(category=ALL·pageSize=30·detail=Y 한 번 — 유아 등 세부 분류는 검색에서 불가),
    ISBN13은 /v1/goods/itemDetail. 걸러냄: ISBN 없음·성인·eBook/음반(goodsType 도서·외서만). 출간일 '20220730'→'2022-07-30',
    소개(contentDetail.bookIntroduction) HTML 제거. 판형 itemFormat='보드북' 또는 제목에 '보드북' → isBoardBook.
    한도: Basic 일 20,000·초당 10 / 제휴 일 100,000·초당 20 (2026.11 실측 사용량 하루 1,000 미만 추정).
  ■ 응답 items[]에 description·isBoardBook·source('yes24'|'kakao') 추가 — 기존 필드 그대로.
  ■ 기록하기: 고른 책이 isBoardBook이면 보드북 체크를 미리 켬(끄기 가능, 판형 누락이 많아 체크박스는 유지 — 실측 보드북 8권 중 3권만 '보드북').
    book_description을 기록 저장·수정 API로 넘겨 books.description에 저장(칸이 없으면 빼고 저장 — lib/bookUpsert).
  ■ 옛 카카오 책 → 예스24: 누가 그 책을 예스24 검색 결과로 다시 고르면(기록·수정·읽고 싶은 책 담기) 표지·링크·소개·절판을 예스24 것으로
    교체(제목·저자는 유지). lib/bookUpsert upgradeBookToYes24. 나머지는 data 탭 순차 보정(아래 요청).
  ■ 화면: 책 페이지·기록 상세 책 정보 카드에 '책 소개 2줄 + 더보기'(그 자리에서 펼침, 500자 넘으면 '예스24에서 전체 보기'),
    예스24 책이면 소개 아래 오른쪽 '도서 DB 제공: 예스24'(구분선 위 — 아래 추천·저장·공유와 분리). components/book/BookIntro.tsx.
    출처 판단 = 저장된 source_url이 yes24.com(lib/bookSource isYes24Book). '책 정보 보기'는 source_url 그대로(예스24 상품 페이지).
    소개는 원문 그대로 자르기만(요약 금지 — 예스24 약관 '왜곡 가공 금지').
  ■ 약관·개인정보처리방침: 같은 YES24_START_AT 기준. 그 전엔 지금 문구 + 상단 '변경 예정' 안내, 그 뒤엔 새 문구·시행일=전환일
    (/terms 서비스 내용·서비스의 변경과 중단·책임의 한계, /privacy 처리 위탁 표에 ㈜예스이십사). 1시간마다 다시 생성(revalidate 3600).
    홈 상단 공지 띠(components/BookSourceNotice, 공지 기간에만, 닫으면 이 기기에서 안 보임). ⚠️ 시행 7일 전에 YES24_START_AT을 넣어 배포할 것.
  ■ 예스24 약관 준수: 출처 표기·상품 링크, 키는 서버 전용, 자체 DB 구축 금지(기록·담기된 책만 저장), 변동 정보(절판 등) 갱신 — 아래 data 요청.

## [요청→data] 2026.11.17 — 예스24 전환 관련 2건
1) books.description 칸 추가 (text, NULL 허용). 책 소개 저장용(최대 2,000자로 잘라 저장).
   코드는 칸이 없어도 동작함(저장 시 PGRST204면 빼고 저장, 화면은 select '*'). 칸이 생기면 그때부터 저장·표시.
   ⚠️ users가 아니라 books라 hide_kakao_id.sql grant 목록과 무관. RLS는 기존 books 정책 그대로.
2) 옛 카카오 책 순차 보정 — YES24_START_AT 이후 실행. 대상: source_url이 yes24.com이 아니고 book_key가 ISBN13(13자리 숫자)인 books.
   예스24 GET https://apis.yes24.com/v1/goods/itemDetail?searchType=ISBN13&query={isbn}&detail=Y (헤더 X-Api-Key)
   → cover_image_url=cover, source_url=link, description=bookIntroduction(HTML 제거), is_out_of_print=/절판|품절/.test(itemStatus),
     itemFormat='보드북'이면 is_board_book=true(이미 true면 그대로, false로 바꾸지 않음). 제목·저자는 바꾸지 않음.
   속도: 1초에 1건 이하(초당 한도 10, 사용자 검색과 나눠 씀), 하루 수백 건 이내. GOODS_002(없음)은 건너뜀. 2026.11 기준 약 250권.
   이후 절판·품절은 주기적으로(예: 월 1회) 같은 방식으로 갱신 — 예스24 약관 '변동 정보 최신 유지'.

## [운영] 2026.11.17 — 예스24 전환 전 할 일
- Vercel 환경변수 YES24_API_KEY 등록(서버 전용, NEXT_PUBLIC 아님). 로컬 .env.local엔 넣어 둠.
- 전환일 결정 → 시행 7일 전에 YES24_START_AT 등록 + 재배포(공지 띠·약관 안내가 그때부터 보임).
- 예스24 애드온(구매 수익 링크)은 신청하지 않음 — 신청하면 해제 불가. 원하면 별도 결정.
- (2026.11.18 확정) 전환일 = 2026-11-25 00:00 KST. YES24_START_AT=2026-11-25T00:00:00+09:00 (로컬 .env.local 반영).
  공지 기간 7일을 채우려면 11.18 안에 master 합치기 + Vercel에 YES24_API_KEY·YES24_START_AT 등록 + 재배포.
- 확인(2026.11.18, 로컬 3002 로그인 상태): (+) 시트 검색·담기→담음 ✓→닫으면 책장 맨 앞 반영, 기록 0건 책 페이지 열림,
  이미 기록한 책은 '읽은 책'. 시험으로 담은 『구름빵: 작아도 괜찮아』는 저장 해제(책 정보 행은 남음 — 기록 0건이라 어디에도 노출 안 됨).

## [요청→data] 2026.11.18 — DB 주간 자동 백업 (운영자 요청: DB 소실 우려)
배경: Supabase 무료 플랜은 자동 백업이 없다(일일 백업은 Pro 이상). 지금은 DB가 지워지면 되돌릴 방법이 없음.
⚠️ GitHub 저장소 aylinative/chaekugajungwon은 공개(public) — 백업 파일은 반드시 암호화, 저장소에 커밋 금지.
방식(권장, 비용 0): GitHub Actions 주 1회 예약 실행
  1) .github/workflows/db-backup.yml — schedule cron '0 18 * * 0' (매주 월 03:00 KST) + workflow_dispatch(수동 실행)
  2) pg_dump: 서버와 같은 주 버전 클라이언트(Supabase 대시보드 Settings→Infrastructure에서 Postgres 버전 확인, 예: postgres:17 이미지)
     접속 = Supabase '세션 풀러' 연결 문자열(GitHub 러너는 IPv6 직접 연결 불가) → 저장소 Secret SUPABASE_DB_URL
     명령: pg_dump --format=custom --no-owner --no-privileges --schema=public --schema=auth -f backup.dump "$SUPABASE_DB_URL"
       (auth 스키마 포함 — 로그인 계정 users와 연결. storage 스키마는 메타데이터만이라 선택)
  3) 암호화: gpg --batch --symmetric --cipher-algo AES256 --passphrase "$BACKUP_PASSPHRASE" → backup-YYYYMMDD.dump.gpg
     Secret BACKUP_PASSPHRASE — 운영자가 따로 안전하게 보관(잃으면 백업을 못 엶).
  4) actions/upload-artifact로 보관(retention-days: 90 → 최근 약 13주). 암호화된 파일만 올림.
  5) 실패 시 GitHub가 운영자 메일로 알림(기본). 
  6) 첫 실행 후 복원 시험 1회: 받은 파일 gpg 복호화 → 로컬/임시 DB에 pg_restore --list 로 테이블 목록 확인(운영 DB에 복원 금지).
  7) 복원 절차를 docs에 짧게 기록(누가·어떻게 받고·풀고·복원하는지).
빠지는 것: 참고사진(Storage post-images 파일)은 pg_dump에 안 들어감 → 필요하면 별도(용량 작으면 같은 작업에서 Storage API로 내려받아 암호화).
대안: Supabase Pro($25/월) 일일 백업 7일 보관 — 비용 대신 손 안 가는 방법.
운영자가 할 일: GitHub 저장소 Settings→Secrets에 SUPABASE_DB_URL, BACKUP_PASSPHRASE 등록(값은 채팅에 붙이지 말 것).

## 2026.11.18 — 기록 상세(/posts/[id]) 정리
[9장 책육아 일기 '일기 날짜' 문장 수정] 아이 나이는 '작성자 본인 화면에만(기록하기·내 기록 상세·마이 캘린더)' → '기록하기·마이 캘린더에만'.
  기록 상세는 작성자 본인에게도 그날 아이 개월수를 표시하지 않음(2026.11.18 운영자). 날짜는 닉네임과 같은 줄 오른쪽.
[10.1 ③ 문장 수정] '공유는 상단 ⋯ 메뉴' → 공유는 책 페이지처럼 책 정보 영역 저장 버튼 옆(ShareButton, 링크=이 기록).
  ⋯ 메뉴(PostActionsMenu)는 삭제(작성자)/숨김(운영자)·신고·차단만. 넣을 항목이 없으면(비로그인 등) ⋯ 버튼 자체를 안 그림.

## 2026.11.19 — 책 검색창 카메라 버튼 (기록하기·읽고 싶은 책 담기 공통)
[13.1 검색 UX 줄 뒤에 추가] 책 검색창 안내 '제목, 작가, ISBN으로 검색'(기록하기·담기 시트 통일, ISBN 숫자 입력도 검색됨).
  검색창 오른쪽 버튼은 바코드 모양 → 카메라 아이콘(CameraIcon, components/record/BarcodeScanner에서 공용 export) — 바코드 모양은 무슨 버튼인지 잘 안 읽힘.
  무엇을 찍는지는 스캔 화면이 안내: 제목 '바코드 찍기', 카메라 켜는 동안부터 '책 뒤표지의 바코드를 찍어 주세요' + 네모 안 흐린 바코드 그림.
  별도 안내 카드·팝업은 두지 않음(두 화면에 각각 넣어야 하고 흐름을 막음, 2026.11.19 운영자).

## 2026.11.19 — 기록하기 일기 날짜 아래 아이 나이 삭제
[9장 '일기 날짜' 문장 수정] 아이 나이 표시는 '기록하기·마이 캘린더' → '마이 캘린더'만. 기록하기도 날짜 칩만(제목 줄과 세로 가운데 정렬), 아이 정보 조회도 삭제.

## 2026.11.20 — 홈 카드 정리·아이 시기 토글 기본 켬·추천 시트 문구
[6.3 표 '우리 아이 반응'·'나도 추천해요'·'저장 버튼' 행 수정] 홈 카드(BookCard, 시기 더보기 포함)에서 기록 수·추천 수·저장 버튼 줄 삭제(2026.11.20 운영자):
  추천순 정렬이 이미 반영하고 책 페이지에 다 있으며, 이용자가 적은 지금 작은 숫자가 한산한 인상을 줌. 카드 = 표지·제목·대표 반응·시기·주제.
[5.1 로그인 필요 줄·FeedSections] '우리 아이 시기 먼저' — 아이 정보가 있으면 기본 켬, 끄면 이 기기에 기억(localStorage feed:byChild=off).
  (2026.11.20 기준 가입 160명 중 아이 정보 입력 138명 = 86%)
[10.3 시트 구성 '제목' 줄 수정] "어느 시기 아이에게 추천하시나요? (복수 선택 가능)" — 지금 아이 시기 하나만 고르는 쏠림 방지. 괄호는 작은 회색 글씨.
[15장 Deferred TODO에 추가] □ [홈 카드] 기록 수·추천 수·저장 다시 노출 검토 — 기록·추천이 충분히 쌓여 숫자가 '활발함'으로 읽힐 때(2026.11.20 운영자). 옛 코드는 git 60c2eaf 이전 BookCard.

## 2026.11.20 — 읽고 싶은 책 '추천이유' 메모 (포스트잇)
[요청→data] bookmarks에 메모 칸 추가 (코드 배포 전에 실행 필요):
  alter table public.bookmarks add column if not exists memo text check (memo is null or char_length(memo) <= 200);
  - RLS는 기존 bookmarks 정책(본인만 읽기·쓰기) 그대로. update 정책이 없으면 본인 update 허용 정책 추가
    (create policy ... for update using (auth.uid() = user_id) with check (auth.uid() = user_id)).
  - 탈퇴 함수(delete_my_account)는 bookmarks 행을 지우므로 변경 불필요.
[11.3 마이페이지 ② 아래에 추가] '추천이유' 메모(bookmarks.memo, ≤200자, 본인만): 담기 시트에서 '담기' 직후 그 줄 아래 칸(선택),
  책 페이지 표지에 붙은 포스트잇(components/book/WishMemoSticky — '추천이유 : …' 한 줄, ✕=귀퉁이 탭으로 접기, 글씨=시트에서 보기·고치기·지우기,
  메모 없으면 '+ 추천이유' 탭), 마이 책장 표지에 메모지 한 줄. 메모지 색 #FBEFB8은 '내 개인 메모' 전용.
  저장 해제·기록하면(자동 해제) 메모도 사라짐(운영자 (나)안). API: PATCH /api/books/[id]/bookmark {memo}.
  ⚠️ 이전 안(말풍선+📝 버튼)은 '책육아 기록이 있다'처럼 보여 폐기(2026.11.20 운영자).

## 2026.11.20 — 없는 주소 안내 페이지
[10.2 또는 19.2 끝에 추가] 없는 주소(통합·정리된 책의 옛 ISBN 등)는 한국어 안내(app/not-found.tsx — '찾는 페이지가 없어요' + 책 검색·홈).
  옛 주소 넘기기(301)는 하지 않음(2026.11.20 운영자 — 옛 책은 정보가 없음). 응답은 로딩 뼈대 스트리밍 때문에 200이지만 Next가 noindex를 붙여 검색에 안 잡힘.
[13.1 끝에 추가] 통합한 책(lib/mergedBooks.ts MERGED_BOOKS, 옛 ISBN→남긴 ISBN): 책 검색(/api/books/search — 기록하기·담기·검색 공용)에서 옛 판을 빼고,
  옛 판 바코드·ISBN을 넣으면 남긴 책으로 찾음. data 탭이 DB에서 통합하면 여기에 한 줄 추가. 첫 항목: 사과가 쿵 9788943306090 → 9788943302344 (2026.11.20).
[위 '추천이유' 메모 수정 — 2026.11.20 운영자 피드백] 포스트잇(노랑·기울기·고정폭, 표지·소개 가림) 폐기 →
  책 페이지: 책 정보 오른쪽 칸 '책 정보 보기' 아래(비어 있던 자리)에 '저장됨'과 같은 초록 칩 + 북마크 아이콘 '추천이유 : …'(내용 길이만큼, 최대 2줄),
  누르면 시트(보기·고치기·지우기). 메모 없으면 '+ 추천이유 메모' 글자 링크. 컴포넌트 이름 WishMemoSticky → components/book/WishMemoNote.
  마이 책장: 표지 왼쪽 아래 흰 작은 칩(북마크 아이콘 + 메모, 내용 길이만큼, 홈 보드북 배지와 같은 모양). 노란 메모지 색 사용 안 함.
[위 '추천이유' 메모 재수정 — 2026.11.20 운영자] 초록 칩+북마크 아이콘도 크고 '저장됨'과 겹쳐 보여 폐기 →
  책 페이지: '책 정보 보기' 아래 상자·색·아이콘 없는 작은 회색 글자 '추천이유 : …'(최대 2줄, 누르면 시트). 메모 없으면 '+ 추천이유 메모' 회색.
  마이 책장: 표지 위 표시 없음 → 선반 바 아래 그 책 칸에 회색 작은 글자 한 줄(그 줄에 메모가 있을 때만 줄 생김).
[위 '추천이유' 메모 최종 — 2026.11.22 운영자] 마이 책장 표시 삭제(많아지면 지저분). 책 페이지에서만: '저장됨'과 같은 연초록 배경(bg-main/10) 작은 글자 상자,
  아이콘 없음, 최대 2줄. 담기 시트: '담음 ✓'을 누르면 담기 해제(DELETE /api/books/[id]/bookmark, 메모도 함께 사라짐), 실패 시 '빼지 못했어요' 안내.
  메모 칸은 시트에서 새로 담은 책에만(전에 담은 책은 기존 메모를 덮어쓰지 않게 — 메모는 책 페이지에서). 시트를 닫으면 진행 중 담기·해제가 끝난 뒤 새로고침.

## 2026.11.23 — 같은 책 재독 기록
[11.4 또는 9장 뒤에 새 절로 추가] 재독(같은 책을 또 읽음) = 새 기록 1건(posts 행, DB 변경 없음).
  - 진입: 기록하기에서 이미 기록한 책을 고르면 '이미 기록한 책이에요' + [기록 보기](상세 → 거기서 수정) [또 읽었어요] / 기록 상세(본인) [📖 또 읽었어요] /
    책 페이지 기록자에게 '또 읽으셨나요?' 안내 상자(운영자: 별로면 뺄 수 있음).
  - 화면: /recommend/create?again=<postId> — 그 기록(가장 최근)의 책(고정)·추천 시기·반응·글밥량·주제(원래 고른 경로 복사, 그 외는 all)·보드북으로 채우고
    일기·날짜(오늘)·사진만 새로. 헤더 오른쪽 'N번째 기록'. 이탈 확인은 불러온 직후 상태 기준. 저장 = POST /api/recommend + again_of.
  - 저장 API: 같은 책의 내 기록이 있으면 409(실수 중복 방지), 단 again_of가 같은 책의 내 기록이면 허용. 409엔 existingPostId → 폼이 [기록 보기][또 읽었어요] 표시.
    수정 화면의 '이미 기록한 책' 확인은 책을 바꿀 때만(같은 책 다른 회차 때문에 수정이 막히지 않게).
  - 'N번째'(lib/readOrder): 한 사람의 같은 책 기록 중 일기 날짜 순(같은 날은 쓴 순서), 2 이상만 날짜 위에 작게 — 책 페이지 카드·기록 상세.
  - 책 페이지 기록: 사람별로 묶고(가장 최근 읽은 순), 같은 사람의 재독은 한 줄 가로 스와이프(components/book/RecordSwipeRow, 최신 회차 먼저,
    다음 카드 살짝 보임 + 얇은 진행 바). 3개+펼쳐보기는 사람(줄) 기준. 차단한 사람은 줄 전체를 커버 하나로.
  - 숫자: 기록 수는 재독마다 늘고 책 수(ISBN)는 그대로 — 마이 통계·캘린더·책장은 원래 이 규칙이라 변경 없음. 추천 시기 분포는 사람당 1표라 영향 없음.
  - 홈 피드 집계(대표 반응·시기별 기록 수)에는 재독이 더해짐 — 지금 규모에선 그대로(운영자 확정).
[15장 Deferred TODO에 추가] □ [재독] 홈 피드 집계를 '사람당 최근 1건' 기준으로 — 재독이 많아져 대표 반응·기록 수가 한 사람에 쏠리면(data 탭 뷰 수정). (2026.11.23)
[14장 디자인 시스템에 추가 — 2026.11.23 운영자] 메인 올리브색(bg-main 채움·연한 배경)은 꼭 강조할 주 행동에만. 보조 버튼은 흰(bg-surface)·회색(bg-surface-muted)·선(border-main/40).
  적용: 이미 기록한 책 [또 읽었어요] → [기록 보기]와 같은 흰 버튼 / 참고사진 [촬영] → [사진 선택]과 같은 선 버튼 /
  기록 상세 [또 읽었어요] → [기록 수정]과 같은 회색 / 책 페이지 '또 읽으셨나요?' 상자·버튼 → 회색 상자·흰 버튼 / 재독 진행 바 → 무채색.
[11.6 재독 수정] 책 페이지 재독 카드는 한 장씩 전체 폭(옆 카드 살짝 보이기 뺌 — 카드 모양이 어긋남), 진행 바만으로 옆 카드 표시.

## 2026.11.24 — 책 페이지에서 기록 남기기 = 그 책 그대로
[10.2 책 페이지 또는 11.6 뒤에 추가] 책 페이지 '이 책, 아이와 읽어보셨어요? [기록 남기기]' → /recommend/create?book=<book_key>.
  기록하기가 우리 DB(books)에서 그 책을 불러와 바로 골라 둠(다시 검색하지 않음) — 같은 책이 판형마다 따로 생겨 기록이 흩어지는 것 방지(운영자).
  다른 판형이면 '선택한 책 지우기(✕)'로 바꾸면 됨. 미리 골라 온 책·그에 따라 켜진 보드북 체크만으로는 이탈 확인 안 띄움.
  응답 전에 사용자가 다른 책을 골랐으면 덮어쓰지 않음. 검색 결과 화면의 '첫 기록 남기기'(DB에 없는 책)는 지금처럼 ?query=.

## 2026.11.24 — 기록 상세: 기록 권유 상자 + 책 정보 카드 → 책 페이지
[10.1 기록 상세에 추가] 로그인한 사람이 남의 기록을 볼 때도 책 페이지와 같은 권유 상자(components/book/RecordNudge — 책 페이지와 공용):
  아직 기록 안 함 → '이 책, 아이와 읽어보셨어요? [기록 남기기]'(?book=, 올리브) / 기록함 → '또 읽으셨나요? [또 읽었어요]'(?again=가장 최근 내 기록, 회색).
  작성자 본인은 아래 [또 읽었어요] 버튼이 이미 있어 상자 없음.
  책 정보 카드의 표지·제목 영역 전체를 누르면 /book/[book_key](모든 사람의 기록이 모인 책 페이지)로 — 영역을 덮는 링크, '책 정보 보기'(외부)만 그 위.
  '내 기록 있음' 판정은 두 화면 모두 삭제한 기록 제외(삭제했으면 다시 '나도 추천해요'·'기록 남기기').

## 2026.11.24 — 기본 색 확정 + 보조 버튼 2곳 선 버튼
[7장 📌 기본 컬러 문장 · 14.5 · 17장 '기본 베이스 컬러' 행 수정] 기본 색 확정(2026.11.24 운영자): 메인 모스 올리브 #6B7F5E / 포인트 살구 코랄 #E08F5B /
  배경 한지 아이보리 #FBF6EC / 텍스트 잉크 브라운 #3A332B. globals.css '확정 아님' 주석 제거. 올리브는 한 색 — 화면마다 다른 건 투명도(/10 등)만.
[14.7 예시에 추가] 검색 결과 '아직 기록 없는 책' 줄마다의 [첫 기록 남기기], 담기 시트 메모 [저장] → 선 버튼(줄마다 반복되는 보조 행동).
[위 '기록 권유 상자' 수정 — 2026.11.24] 로그인 전에도 표시(카카오톡 안 브라우저는 크롬·앱과 로그인이 따로라 상자가 안 보였음).
  로그인 전 [기록 남기기] = 그 자리에서 로그인 시트(openLoginSheet('record', next=?book=…)) → 로그인하면 그 책이 골라진 기록하기. components/book/RecordNudgeLoginButton.

## 2026.11.25 — 예스24 검색 정렬 + 사과가 쿵 보드북으로
[13.1 '카테고리 노이즈 보완' ① 제목 중복정리 문장 교체] 같은 제목 정리(lib/pictureBookRanking, 2026.11.25 운영자):
  ① 제목·표지가 같은 책(재출간) → 출간일 최신 1권만. 표지는 주소로 비교 불가 → 예스24 '출판사+판형+크기'(editionKey)가 같으면 같은 표지로 봄
     (판형·크기가 모두 비면 합치지 않음). 카카오 결과는 예전처럼 제목만으로 1권.
  ② 제목만 같고 판이 다른 책 → 모두 보이되 예스24 판매지수(salePoint)순. 같은 제목끼리 붙여서, 묶음끼리는 점수 → 묶음 최신 출간일.
[13.1 '통합한 책' 수정] MERGED_BOOKS 비움 — 판형이 다른 책은 통합하지 않는다. 사과가 쿵 06090(보드북, 판매지수 55,446)→02344(양장, 1,146) 통합 해제,
  기록·추천·저장은 data 탭이 보드북(06090)으로 옮김(2026.11.25 운영자).
[9장 보드북 체크 / 8.1 보드북 줄] 기록하기에서 책을 고르면 보드북 체크 = 그 책의 판형(예스24 itemFormat '보드북' 또는 제목) — 켜고 끔(다른 책으로 바꾸면 꺼짐).
[15장 Deferred TODO '검색 정렬 — 예스24 전환 때'] ✅ 완료 표시.

## 2026.11.30 — 기존 책 예스24 일괄 교체 + 사과가 쿵 보드북으로 (운영자 지시로 이 탭에서 직접 DB 적용)
[13.1 끝 또는 13.3에 추가] 기존 DB 책 정보를 예스24로 일괄 교체(2026.11.30): 576권 중 563권 예스24.
  - 바꾼 칸: source_url·cover_image_url·description(2000자)·is_out_of_print, 예스24 판형이 보드북이면 is_board_book=true(17권 새로 표시, false로는 안 바꿈).
    안 바꾼 칸: book_key·title·author·publisher·published_date(주소·표시 유지).
  - ISBN 없는(상품 바코드) 책 10권은 운영자가 준 예스24 상품번호(itemDetail searchType=GOODS_NO)로 교체. 돌잡이 명화는 링크 없어 카카오 유지.
  - 예스24에 없어 카카오 유지 12권: Hi 베이비올 아기(전58권), We Play!, 누가 먹을까, 두드려 보아요!, 라면기차, 소방차가 되었어, 숟가락 비행기 포크 기차,
    엄마의 특별한 선물, 오이잉?, 콧구멍 동굴, 토끼 베이커리 시리즈, 토실이의 생일.
  - 되돌리기: docs/worklog/rollback/20261130_yes24_backfill_rollback.sql (493문장, 바뀌기 전 값).
[11.6 또는 13.1 '통합한 책'] 사과가 쿵: 양장(02344) 책 행을 보드북(9788943306090, 예스24 2124910, 2006-07-15, is_board_book)으로 바꿔
  기록 11건(10명)·추천 4·저장 2가 그대로 보드북으로. 양장 행은 없어짐(/book/9788943302344는 없는 주소 안내).
  되돌리기: docs/worklog/rollback/20261130_sagwa_boardbook_rollback.sql.
[요청→data] docs/worklog/data.md에 위 DB 적용 사실 기록 부탁(운영자 지시로 service-record 탭이 직접 실행 — WORKTREE_RULES 5번 예외).

## 2026.11.30 — '내 기록 제외' 기본 켬 + 홈에 추가 / 카카오 남은 책 정리
[5.1 로그인 필요 줄 · 6장 홈 피드] 홈 정렬 줄 = [우리 아이 시기 먼저][내 기록 제외][정렬] 한 줄(components/feed/FeedToggle — 11px·작은 토글,
  359px 이하는 10px·더 작은 토글. 320/360/390px 실측 한 줄). 두 토글 모두 기본 켬, 직접 끄면 이 기기에 기억(lib/feedPrefs — feed:byChild·feed:excludeMine,
  홈·시기 더보기 공용). 로그인 안 했으면 누를 때 로그인 시트.
  홈 '내 기록 제외': 서버(lib/feed getFeedData)가 시기마다 12 + 상위에 섞인 내 기록 수만큼 보내고 화면이 내 기록을 뺀 뒤 12권(HOME_CARDS_PER_GROUP)으로.
  시기 더보기(GroupBrowser) '내 기록 제외'도 기본 켬 — 주소 ?mine=0이면 끔(뒤로가기 복원, 로그인한 사람이 끈 경우만 남김), 없으면 기기 설정.
[13.1 '기존 책 예스24 일괄 교체' 보충] 카카오로 남은 13권 중 예스24 제목 검색 + 표지 눈으로 비교해 같은 5권을 예스24 최신판으로(책 번호도 예스24 ISBN으로):
  소방차가 되었어·엄마의 특별한 선물·콧구멍 동굴·오이잉?(번호 교체), 두드려 보아요!(1993 카카오 + 1999판 → 이미 있던 2007판 9788958282136으로 합침, 기록 4건·추천 2,
  기록한 사람의 저장 1건 해제). 남은 카카오 8권: 토끼 베이커리 시리즈·누가 먹을까(표지 다름)·토실이의 생일·숟가락 비행기 포크 기차·돌잡이 명화(표지 불확실)·
  Hi 베이비올 아기(전58권)·라면기차·We Play!. 되돌리기 정보 docs/worklog/rollback/20261130_*.json.

## 2026.11.30 — 마이 책장 정렬·주제별 1줄
[11.3 마이페이지 ② 아래에 추가] '아이와 읽고 싶은 책'에 우리집 책장과 같은 정렬 버튼 [등록순(담은 날 최신순, 기본)][제목순] — components/mypage/WishShelfView.
[15장 '주제별 보기' 항목 보충] 우리집 책장 '주제별'은 주제마다 1줄(4권)까지 + 펼쳐보기(Bookshelf rows prop, 기본 3줄) — 주제가 많아져 전체가 너무 길어짐(2026.11.30 운영자).

## 2026.12.01 — 이용자 현황에 기록 통계
[4장 운영자 예외 (3) /admin/users 문장 보충] 기록 현황 추가: 전체·오늘·최근 7일·30일 기록 수(건), 기록한 사람(최근 7·30일),
  '일별 기록 수(최근 14일)' — 일별 신규 가입 아래. 쓴 날(created_at, KST) 기준, 지운 기록 제외, 재독도 1건씩. 괄호 = 그날 기록한 사람 수.
[위 /admin/users 보충 — 2026.12.01 운영자] 페이지가 길어져 상단 탭 [가입][기록]으로 나눔(기본 가입). 주소 ?tab=records — 새로고침·뒤로 가기에도 유지.

## 2026.12.01 — 앱 안내 띠 배너 색
[5.2 아이폰 유니버설 링크 문단 보충] 앱 안내 띠 배너(components/AppBanner — 사파리 외 모바일 브라우저·앱 안 브라우저)를 올리브 배경(bg-main)·흰 글자 + 크림(bg-bg) '앱 보기' 버튼으로.
  홈 배경과 같은 색이라 눈에 안 띄어서(운영자). 사파리의 애플 스마트 앱 배너는 애플이 그려서 색을 못 바꿈.
[위 보충] 개발 서버 확인용 ?banner=preview(개발 모드에서만 아이폰 앱 안 브라우저처럼 배너 표시, 닫기 기억 무시).

## 2026.12.02 — 책 정보 2순위 카카오 → 국립중앙도서관 (data 탭 요청, 전환 2027-01-02)
[13.1 보충] 카카오(다음) 책 검색 API: 2027-01-02 신규 사용 중단, 04-02 종료 → 2순위를 국립중앙도서관 ISBN 서지정보(seoji)로.
  - 스위치 lib/bookSource: NL_START_AT(없거나 잘못되면 기본 2027-01-02T00:00:00+09:00 — 카카오는 이날부터 못 씀), 공지 10일 전(12/23~, nlSourcePhase).
  - 검색 lib/bookSearch: 전환 전 = 지금처럼 예스24 실패 시 카카오 / 전환 후 = 예스24 0건·실패 시 국립중앙도서관,
    제목 검색에서 예스24 결과 제목에 검색어가 하나도 없으면 국립중앙도서관 결과를 뒤에 덧붙임(『똥싼달』 — 예스24가 '똥 싼 바지' 등을 돌려줘 0건이 아님).
    카카오 호출 직전에 전환 여부를 다시 확인(자정 걸친 요청). 국립중앙도서관 응답에 docs 목록이 없으면 오류로 처리.
    대응: EA_ISBN 13자리만(세트 제외)·저자 '글: ;그림:' 역할 떼기·출간일 REAL→PREDATE·표지 https로·FORM_DETAIL 보드북·
    소개 txt(앞 10권, 2초, UTF-8 아니면 EUC-KR)·링크 https://www.nl.go.kr/NL/contents/search.do?kwd=ISBN·editionKey 출판사|판형|크기.
  - 출처 표기: BookIntro source(lib/bookSource bookSourceName) — 국립중앙도서관 책은 '도서 정보 제공: 국립중앙도서관'.
  - 약관(/terms)·개인정보처리방침(/privacy): 공지 기간엔 상단 📢, 전환 후 새 문구·시행일 2027년 1월 2일
    (카카오 줄 = 카카오 로그인만, 국립중앙도서관 줄 '책 정보 검색(예스24에 없는 책이나 예스24 장애 시, 검색어 전달)').
  - 홈 공지 띠 BookSourceNotice kind="nl"(12/23~1/1, 닫으면 그 기기에서 안 보임 — 예스24 공지와 닫기 기록 따로).
  - 확인(로컬, NL_START_AT을 지난 날짜로): 『똥싼달』 ISBN(하이픈 포함)·제목 검색 → nl, 사과가 쿵 → 예스24 그대로, 약관·방침 전환 후·공지 기간 문구.
    기록 저장은 실제 DB에 기록이 생겨 시험 안 함(저장 코드는 출처 구분 없이 같은 경로).
  - Vercel 환경변수: NL_API_KEY(필수, 서버 전용), NL_START_AT(선택 — 없으면 기본값).
[위 보충 — 2026.12.03 운영자] 홈 공지를 겹겹이 쌓기: components/HomeNoticeStack(BookSourceNotice 삭제, 홈에서 NewsStrip 대신).
  책 정보 출처 공지(예스24·국립중앙도서관) → 정원 소식 띠 순서로, 맨 위 하나만 보이고 뒤 공지는 카드 가장자리(최대 2장). ✕로 닫으면 다음이 올라옴.
  닫기 기록은 예전과 같은 키(notice-book-source-…, news:stripClosed) + 저장이 막힌 브라우저에서도 화면에서 바로 닫힘. 공지 글은 단어 단위 줄바꿈(break-keep).
  국립중앙도서관 실제 저장 확인: 『똥싼달』 시험 기록(운영자 계정, post cef7fd43…) — 표지·저자·출판사·출간일·소개 940자·보드북·출처 표기 정상.
[위 보충 — 2026.12.04 운영자] 겹쳐 쌓기 → '한 줄 넘기기 띠'(1번안)로: 높이 고정 한 줄, 공지 2개 이상이면 'n/N' + 5초마다 다음(동작 줄이기 설정·직접 넘기면 멈춤), 좌우 밀기,
  누르면 전문(출처 공지 = /terms, 정원 소식 = 글), ✕는 보이는 공지만. 출처 공지는 '약관' 배지 + '1월 2일부터 책 정보 출처 변경'(한 줄용 짧은 문구).
  시험 기록 『똥싼달』(post·책 행) DB에서 삭제(2026.12.04).

## 2026.12.04 — 주제 여러 개 고르기(조합 찾기) — 운영자 허락으로 텍소노미 파일도 이 탭에서
[8.1 '필터 규칙' 보충 — 자세한 내용 docs/taxonomy/DECISIONS.md 17장] 고른 주제를 모두 가진 책만(책 단위, 같은 주제의 세부끼리도 모두 — 운영자 확정).
  lib/topicDisplay(parseTopicTags·findTag·matchingGroups·passesAll·firstParam), components/feed/TopicFilter·TopicFilterBar(?tags=a,b, replace·스크롤 유지, 빠른 연속 탭 보존),
  app/page.tsx·lib/feed.ts·GroupBrowser 연결, FeedSections hideEmpty(주제 고른 동안 빈 시기 숨김 + 내 기록뿐이면 안내).
  확인: 친구 21권·위로·공감 11권 → 둘 다 2권(그럴 기분이 아니야!·이상한 손님 — DB 대조 일치), 여러 가지 감정+조부모·친척 0권 안내, 옛 ?tag=친구·?cat=가족·반복 주소 정상.

## 2026.12.04 — 기록하기 주제 필수 (운영자)
[8.1·9장 '주제 태그' 보충 — Deferred TODO '[주제 필수]' 확정] 새 기록·수정 모두 주제 1개 이상이어야 저장(화면 검증, 글밥량 다음 순서).
  '선택' 표시 삭제(TopicPicker). 서버(POST /api/recommend)도 tags 없으면 400, 고른 주제가 모두 숨김·삭제돼 남는 게 없으면 롤백 400.
  수정(PATCH)은 서버 검증 안 함(옛 주제 없는 기록 보호 — 화면에서만). 주제 목록을 못 불러오면 화면 검증은 건너뜀(서버는 막음).

## 2026.12.04 — 책육아 일기 최소 5자 (운영자 — '..'처럼 대충 쓴 글 막기)
[9장 '책육아 일기' 보충] 공백·문장부호·기호·이모지는 빼고 글자(한글 자모 포함)·숫자만 세서 5자 이상이어야 저장. lib/diaryText(DIARY_MIN_CHARS=5).
  화면(기록하기 — 새 기록·수정·또 읽었어요) + 서버(POST /api/recommend, PATCH /api/posts/[id]) 모두. 옛 짧은 일기는 수정할 때 늘려야 저장됨.
  예: '..'·'.....'·'좋아요!!'(3)·'ㅋㅋㅋㅋ'(4)·이모지만 → 막힘 / '재밌게 읽음'(5) → 통과.
[위 보충 — 2026.12.04 운영자] 저장 전 확인 문구는 입력을 고치면 바로 지움(주제 고르면 '주제를…' 사라짐). 일기 칸 안내 앞에 '최소 5자 이상으로',
  칸 아래 오른쪽 글자 수('3 / 최소 5자' → 채우면 '12자', 공백·문장부호 제외로 셈).

## 2026.12.04 — 일기 나만 보기 (data 탭 요청, DB: supabase/20261204_data_add_private_diary.sql)
[9장 '책육아 일기' 보충] 기록하기·수정: 일기 칸·글자 수 바로 아래 '🔒 일기 나만 보기'(기본 꺼짐, 또 읽었어요도 꺼짐) + '반응·시기는 다른 양육자에게 보여요'.
  저장 lib/privateDiary: 나만 보기 = 비공개 글 먼저(post_private_diaries upsert) → posts(content=null, diary_private=true) / 공개 = posts(diary_private=false, content) 한 번에 → 비공개 행 삭제.
  새 기록(POST)은 posts insert 때 깃발·빈 content, 실패 시 롤백. 수정(PATCH)은 다른 저장이 다 끝난 뒤 맨 마지막(실패 시 글만 공개되지 않게), diary_private 안 보내면 현재 상태 유지.
  일기 1만 자 상한(lib/diaryText — 비공개 표 CHECK와 맞춤). 수정 화면에서 비공개 글을 못 불러오면 저장 막음. 이탈 확인에 나만 보기 포함.
  표시: 기록 상세·책 페이지 기록 카드 — 본인은 글 + '🔒 나만 보기', 남·게스트는 '🔒 비공개 일기'(글은 내려보내지 않음). 마이 캘린더·상세 메타 설명은 원래 일기 글을 안 씀.
  ⚠️ 코드가 posts.diary_private를 읽으므로 SQL을 먼저 적용한 뒤 배포(안 하면 기록 상세·책 페이지가 열리지 않음).
  Codex 지적 5건 → 반영 3(공개 전환을 맨 마지막으로·비공개 저장 순서·불러오기 실패 시 저장 막음+이탈 확인) / 기각 2(같은 사람 동시 수정·롤백 이중 실패 — 드묾).
[위 보충 — 2026.12.04 운영자] '나만 보기'를 일기 칸 바로 아래 한 줄로(왼쪽 '🔒 나만 보기' 작은 체크, 오른쪽 글자 수) — 떨어져 있어 다른 기능처럼 보여서.
  문구는 '비공개' 대신 '나만 보기'(누가 보는지 바로 읽힘, 상세·책 페이지 표시와 같은 말). 안내는 켰을 때만 '일기 글만 숨겨요. 반응·시기는 다른 양육자에게 보여요'.

## 2026.12.08 — 큐레이션 책(기록 없이 운영자가 등록한 책) 화면 (data 탭 요청)
[6.2·10.2·13.3 보충] DB(data 탭 적용): books.operator_groups·operator_density, book_topics. 홈 뷰 book_feed_cards 변경은 이 배포 뒤 data 탭이 적용.
  - 큐레이션 판정: 뷰 행의 group_post_counts 값이 모두 0(새 칸 is_curated는 읽지 않음 — 뷰 바꾸기 전 배포 오류 방지). BookCard.isCurated.
  - 정렬 lib/ranking: 섹션마다 기록 있는 책 먼저(기존 규칙), 큐레이션 책은 뒤에 매일 랜덤. 피드 캐시 키 public-feed-v4.
  - 카드: 큐레이션은 반응 캡션 없음(reaction 0). 표지가 빈 책은 예스24 itemDetail(ISBN)을 하루 캐시해 채움(lib/yes24Detail, DB 저장 안 함), 없으면 제목 카드.
  - 책 페이지: 기록 없으면 글밥량 = books.operator_density, 주제 = 기록 주제 + book_topics(세부 있으면 주제 생략),
    빈 기록 자리 '첫 기록 남기기'(?book=, 로그인 전이면 로그인 시트 — 아래 기록 권유 상자는 기록 있을 때만), 기록 0개 메타 설명,
    표지·소개 폴백(예스24 하루 캐시, 출처 '도서 DB 제공: 예스24'). 운영자 추천 시기는 분포·제목에 안 씀.
  - 표지·소개 저장: 기록·수정·담기(검색·책 페이지)가 '성공한 뒤에만' lib/bookUpsert fillMissingBookInfo로 예스24 표지·소개·절판 채움(정원 소식 연결 등은 안 채움).
  - 확인(로컬): 『하얀 크리스마스』 표지·소개·#크리스마스 #겨울·첫 기록 버튼·메타 설명·og 이미지. 홈 정렬은 가짜 카드로(기록 있는 책 > 큐레이션 랜덤).
    큐레이션 책을 실제로 기록해 표지 채우기는 운영 DB에 기록이 생겨 시험 안 함.
  - Codex 6건 반영(책 페이지 담기도 채우기·성공 뒤에만 채우기·표지 있고 소개 없을 때·폴백 소개 출처·빈 문자열 표지·새 파일 추적).

## 2026.12.08 — 홈 숫자 띠(home-stats) Step 0 결정 — 작업은 큐레이션 뒤로 미룸
  운영자: ① 운영자 계정 기록도 셈(579·493권 기준) ② 테스트 계정도 포함(계정으로 빼는 조건 없음) ③ 약관 공지가 숫자 띠보다 먼저,
  약관 공지 닫기 기록은 쿠키로 옮겨 서버에서 판단(추천안). 다음: Step 1(집계 SQL·하루 캐시).
[위 큐레이션 보충 — 2026.12.08 data 탭 정정] 큐레이션 책도 예스24 표지·소개를 DB에 저장(data 탭이 30권 채움 확인). 화면용 하루 캐시(6번)는 뺌 —
  홈 카드·책 페이지는 다른 책처럼 DB 값. 기록·담기 성공 뒤 표지·소개가 비어 있으면 채우는 안전장치(fillMissingBookInfo, lib/yes24Detail)는 유지.

## 2026.12.08 — 홈 숫자 띠(home-stats) Step 1: 집계 함수 + 하루 캐시
[CLAUDE.md 반영은 Step 4에서] DB 함수 public.get_site_stats() — 운영 DB에 이 탭이 적용(운영자 지시, 12.08). SQL 파일 보관은 data 탭 몫(supabase/ 담당).
  오늘 0시(KST) 전까지('어제까지'): record_count(지운 기록 제외) / book_count(기록 1개 이상 책, 큐레이션만 된 책 제외) /
  member_count(가입자 전체) / week_record_count(어제까지 7일) / as_of. 운영자·테스트 계정 포함(운영자 결정), 탈퇴는 DB에서 삭제돼 자동 제외.
  security definer, anon·authenticated 실행 권한. 적용 시점 값 578·493·229·103(미리 센 값과 일치), 게스트 REST 호출 200 확인.
  ```sql
  create or replace function public.get_site_stats() returns json language sql stable security definer set search_path = public as $$
    with c as (select (date_trunc('day', now() at time zone 'Asia/Seoul') at time zone 'Asia/Seoul') as t)
    select json_build_object(
      'record_count', (select count(*) from posts p, c where p.hidden_at is null and p.created_at < c.t),
      'book_count', (select count(distinct p.book_id) from posts p, c where p.hidden_at is null and p.created_at < c.t),
      'member_count', (select count(*) from users u, c where u.created_at < c.t),
      'week_record_count', (select count(*) from posts p, c where p.hidden_at is null and p.created_at >= c.t - interval '7 days' and p.created_at < c.t),
      'as_of', (select t from c));
  $$;
  revoke all on function public.get_site_stats() from public;
  grant execute on function public.get_site_stats() to anon, authenticated;
  -- 되돌리기: drop function if exists public.get_site_stats();
  ```
  서버: src/lib/siteStats.ts getSiteStats() — unstable_cache 키에 오늘 날짜(KST) → 하루 1회 집계, 실패는 캐시 안 하고 null(띠 안 보임). 아직 화면에서 안 씀(Step 2).

## 2026.12.08 — 홈 숫자 띠 Step 2: 띠 자리 하나 + 숫자 띠
[CLAUDE.md 반영은 Step 4에서] 홈 상단 띠 자리 하나를 서버가 정함(lib/homeStrip): ① 약관(출처) 공지 열림 → 공지 띠 ② 비로그인 1~3번째 방문 → 숫자 띠(components/home/StatsBand)
  ③ 그 밖 → 정원 소식 띠 ④ 없으면 없음. 숫자 집계 실패 시 숫자 띠 없이 ③으로.
  쿠키: bg_visits('횟수.YYYY-MM-DD', 같은 날 1번, 1년 — 브라우저 VisitCounter가 서버가 정한 날짜로 기록) / bg_notice_closed(닫은 공지 id 최근 20개, 1년).
  닫기 기록을 localStorage → 쿠키로(서버가 처음부터 빼고 그림). 예전 localStorage 닫기 기록은 처음 한 번 쿠키로 옮김(그 한 번은 띠가 잠깐 보였다 사라질 수 있음).
  숫자 띠: '어제까지 책육아 기록 N개 · 그림책 N권', 44px, 시안 색 #E6EDE0, 애니메이션·닫기 없음, 379px 이하에선 '어제까지' 생략.
  ⚠️ Step 4 개인정보처리방침 9장에 두 쿠키(방문 횟수·닫은 공지) 함께 적을 것.

## 2026.12.10 — 시기 더보기가 홈에서 고른 주제를 이어받게 (운영자)
홈에서 주제를 고르고 시기 '더보기'를 누르면 주제가 풀린 '전체'로 열리던 문제. GroupSection 더보기 주소에 홈 상태(cat·tags, 정렬, 내 기록 제외 끔=mine=0)를 붙임
(시기 더보기 GroupBrowser가 원래 읽던 주소 값). 시기 더보기 '‹ 홈'도 지금 고른 주제를 가지고 홈으로(components/feed/GroupHomeLink).
책 페이지·검색의 '‹ 홈'은 어디서 왔는지 모르는 진입(검색 유입 등)이 많아 그대로(뒤로 가기는 주소가 남아 주제 유지).

## 2026.12.10 — 홈·시기 더보기 토글을 세션 동안 기억 (운영자)
[CLAUDE.md 5.1 '토글' 문구 갱신 필요 — 12.04 '들어올 때마다 켬' → 세션 시작 땐 켬, 그 세션은 마지막 선택 유지]
'우리 아이 시기 먼저'·'내 기록 제외': 세션 쿠키 bg_t_child·bg_t_mine('0'=끔, 브라우저 닫으면 사라짐). lib/feedToggleCookies(공용 값) + lib/feedToggles(useFeedToggle 훅).
서버(홈·시기 더보기)가 쿠키를 읽어 첫 화면부터 같은 상태 → 홈 끔 → 주제 → 더보기(끔) → 뒤로 가기 홈(끔). 시기 더보기 주소의 ?mine=0은 폐지(쿠키로).
TopicFilterBar도 같은 쿠키를 직접 읽음(EXCLUDE_MINE_EVENT 삭제 — 새로고침 첫 화면에서 칩과 피드가 어긋나던 것). 다른 탭에서 바꾼 값은 쿠키가 우선.
⚠️ 개인정보처리방침 9장(쿠키) — home-stats Step 4 때 이 세션 쿠키도 함께 적을 것.

## 2026.12.10 — home-stats Step 3 + 숫자 표시 방식 변경 (운영자)
[CLAUDE.md 반영은 Step 4에서]
- 기록 완료 화면: POST /api/recommend가 저장 직후 recordOrdinal(지운 기록 제외, 이 기록 created_at 이하 수)·myOrdinal(내 기록 수, 재독 포함)을 돌려줌(캐시 없음).
  기록하기 화면이 새 기록·또 읽었어요 저장 후 폼 대신 components/record/RecordDoneScreen(같은 주소, 이탈 확인 해제) — [내 기록 보기]=기록 상세 / 홈으로. 순번을 못 받으면 예전처럼 바로 기록 상세.
- 숫자 표시 변경(운영자 — 홈에 계속 보일 필요 없음): Step 2의 홈 상단 숫자 띠·방문 횟수(bg_visits, 실서비스 미배포) 삭제 →
  components/home/DailyStatsBanner: 그날(KST) 첫 홈 진입 때 화면 가운데 카드 5초 + ✕, 로그인 여부 무관, 본 날짜 localStorage(bg:stats-seen).
  배경 막 없음(누르기 막지 않음·피드 안 밀림). 안내 팝업·로그인 시트(aria-modal) 열린 동안은 띄우지·지우지 않고 기다림(OnboardingModal에 role=dialog aria-modal 추가).
  홈 공지 띠는 원래대로(약관 공지+정원 소식 넘기기), 닫기 기록만 쿠키 bg_notice_closed(서버가 처음부터 빼고 그림)로 유지.
- 홈만(사이트 아무 화면 X): layout은 공용 파일 + 검색으로 들어온 책 페이지 팝업은 구글 모바일 감점 대상이라. 앱·사이트를 켜면 첫 화면이 홈.

## 2026.12.10 — 정원 소식 책 여러 권 + 숫자 배너 스플래시 대기 (운영자)
- 정원 소식 글쓰기(NewsEditor): 책 여러 권은 원래 저장되나(news_post_books) 넣는 방법이 안 보였음 → 넣은 책 줄마다 [삭제], 넣은 책이 있으면 [+ 책 추가]로 검색 칸,
  추가하면 칸 닫힘(검색 결과 버튼 '추가'/'추가됨 ✓'), '넣은 책 N권 · 넣은 순서대로'. 이벤트 링크 책 목록을 못 찾으면 검색 칸 자동 열림.
- 하루 숫자 배너: 시작 화면(Splash, data-splash)이 사라진 뒤에 뜸 — 개발 서버 실측: 스플래시 ~3.5초 뒤 배너 5초, 같은 날 재방문 없음, 다음 날 다시.
- 개발 확인용 /recommend/create?donePreview=1 (개발 서버만, 로그인 불필요, 저장 안 함).
- 홈 공지 띠: 이미 한 칸 롤링(1/2, 5초, ✕는 보이는 공지만) — NL 공지 기간으로 당겨 확인(약관 1/2 → 책 소식 2/2).

## 2026.12.11 — 숫자 배너가 공지 띠 옆 아이콘으로 날아 들어가기 (운영자)
홈 공지 띠 오른쪽 게시판 아이콘(components/home/StatsIconButton, 띠와 같은 48px 흰 카드). 하루 숫자 배너가 5초 뒤(✕도) 아이콘 쪽으로 작아지며 날아가 사라지고
아이콘이 살짝 튐(동작 줄이기 설정이면 그냥 사라짐). 아이콘을 누르면 언제든 다시 보기(5초 뒤 다시 날아감, 본 날짜는 안 바꿈).
공지가 없으면 아이콘만 오른쪽에. HomeNoticeStack 바깥 여백은 홈 화면 줄이 가짐. 개인정보처리방침은 그대로(운영자 — '화면 설정을 기기에 저장'으로 충분).

## 2026.12.11 — 하루 숫자 배너·아이콘 숨김 (운영자)
아이콘 자리는 헤더 확성기(정원 소식)와 돋보기 사이여야 하고, 배너 디자인을 바꾼 뒤 확인하고 다시 켜기로. src/app/page.tsx SHOW_SITE_STATS=false(컴포넌트·집계 함수는 그대로).

## 2026.12.11 — 하루 숫자 배너 새 디자인 + 아이콘 헤더로 (운영자 샘플)
배너: 어두운 막 + 가운데 흰 카드(272px) — 로고 닮은 그림(나무·책·하트 SVG) + "M월 D일까지 함께 쌓았어요" + "어제까지 책육아정원 기록" + 기록 N개/그림책 N권(숫자 22px). 진행바 없음, 3초, 아무 데나 누르면 닫힘 → 헤더 아이콘으로 날아감.
아이콘: FeedHeader 확성기와 돋보기 사이(StatsIconButton, 옆 아이콘과 같은 22px 선 클립보드). 공지 띠는 원래 폭. page.tsx SHOW_SITE_STATS=true(배포 전 운영자 확인 필요).
  12.11: 날짜 줄 뺌·여백 줄임, 제목 "어제까지 쌓인 책육아정원 기록" 16px 한 줄(폭 212/232px 실측). 다시 켜서 배포(SHOW_SITE_STATS=true).

## 2026.12.14 — 책 상세 도서관 찾기·저장 버튼 다듬기 (운영자)
- "도서관에서 찾기 ›" 이모지 삭제, "책 정보 보기 ›"와 같은 12px·보통 굵기·밑줄(LibraryFindLink).
- 소장 줄(LibraryFindHoldings) "금천구에 4곳 · 지역 변경"(간결하게, 360px도 한 줄)을 오른쪽 칸 "도서관에서 찾기" 바로 아래로 — 추천이유 메모보다 먼저. 좁은 화면(360px)은 "지역 변경"이 다음 줄로 통째로.
- 저장 버튼: 담은 사람 5명 이상이면 버튼 안 "저장됨 +5"(추천함 · 🌸 +1처럼), 버튼 아래 "N명이 담았어요" 줄 삭제(BookmarkButton detail).

## 2026.12.15 — 기록 상세에도 도서관 찾기 + 새 화면은 맨 위부터 (운영자)
- 기록 상세(/posts) 책 정보 카드에 도서관 찾기(LibraryFind·Link·Holdings) + 출처 "소장 정보: 도서관 정보나루" — 책 페이지와 같은 구성. 카드 덮개 링크 위(relative z-10). book_key 없으면 안 보이고 소장 수도 안 물음.
- 운영자 규칙: 책 페이지 책 정보 카드 작업 땐 기록 상세에도 할지 항상 먼저 물어볼 것.
- components/ScrollTopOnEnter: 책·기록 상세·시기 더보기에 새로 들어오면 맨 위로(휴대폰 스크롤 관성이 새 화면까지 이어지는 경우 대비 — PC 크롬 흉내로는 재현 안 됨).
  뒤로·앞으로 가기로 돌아온 화면(popstate 4초 안 + 그때 주소와 같을 때)은 그대로 — 시기 더보기 목록 위치 유지(개발 서버 확인: 책 0 / 뒤로 2500 유지). 시트 닫기 history.back()은 주소가 같아 영향 없음.

## 2026.12.17 — "책육아 일기" → "그림책 일기" (운영자)
기록하기 칸 제목·입력 안내 오류("그림책 일기를 입력해주세요")·lib/diaryText 길이 오류 문구(화면·저장/수정 API 공용). 어른 대상 그림책도 자연스럽게.
서비스 소개 문구(이용약관·로그인 시트·llms.txt의 "책육아 일기")는 그대로. 어른만 고를 때 아이 반응 선택 항목화는 운영자 보류(DB·피드 뷰 영향 — child_reaction NOT NULL·피드 반응≥2).

## 2026.12.18 운영자 큐레이션 책 목록
- /admin/curation(운영자 전용, getIsOperator 가드): 큐레이션 책(operator_groups 또는 운영자 book_topics) 목록. 기본 기록 적은 순(0개 먼저), ?sort=many 기록 많은 순. 표지·제목·운영자 시기·주제·기록 수·내 기록 있음/[기록 남기기](?book=).
- 마이페이지 운영자 링크 줄에 '큐레이션 책'. DB 변경 없음.
- 결정(운영자): 큐레이션 시기를 기록과 합치는 안은 폐기 — 열매 칸에서 눌렀는데 꽃잎 기록이 보이는 게 이상해서. 지금 구조 유지, 운영자가 기록으로 채움.
- CLAUDE.md 반영 요청: 4장 운영자 예외 화면 목록에 (4) /admin/curation 추가.

## 2026.12.18 앱 다운로드 띠 (안드로이드 앱 출시)
- AppBanner: 안드로이드 = 플레이 스토어(kr.co.bookgardening.android), PC = [App Store][Google Play] + 문구 '앱으로 더 편하게', 홈 화면 웹앱에도 표시.
- 아이폰·아이패드 사파리 탭은 애플 스마트 앱 배너 유지(앱 있으면 바로 열기 — 올리브 띠로 바꿨다가 같은 날 되돌림). 아이폰 앱 안 브라우저·크롬·홈 화면 웹앱은 올리브 띠.
- 우리 앱 안은 숨김: 아이폰 UA BookgardeningApp / 안드로이드 TWA referrer android-app:// (그 탭 sessionStorage 기억). 운영자 실기기 확인(안드로이드·아이폰) 완료.
- 닫기 = 그날만(localStorage appBannerDismissedDay, 화면 복귀 때 다시 확인), 다음 날 다시.
- CLAUDE.md 반영 요청: 5.2 '아이폰 유니버설 링크' 문단의 AppBanner 설명을 위 내용으로.
- (추가) 안드로이드 '앱 보기' = 앱 있으면 보던 화면을 앱으로 바로: 크롬은 intent://+package+browser_fallback_url(없으면 스토어), 앱 안 브라우저(스레드 등)는 패키지 없는 VIEW/BROWSABLE intent(앱 있으면 앱 — assetlinks, 없으면 기본 브라우저). 1.5초 뒤에도 화면 그대로면 스토어. 스레드 실기기 확인 완료(스레드 '앱을 나갑니다' 확인창은 스레드 것이라 못 없앰).

## 2026.12.22 기록하기 '큐레이션으로 등록'(운영자)
- [4장 운영자 예외 또는 6.2 큐레이션 책 뒤] 기록하기 새 기록 화면 맨 위 운영자 전용 체크 '큐레이션으로 등록'(세션 동안 기억 sessionStorage record:curation). 켜면 제목 '큐레이션 등록', 필수 = 책·추천 시기·주제, 글밥량·보드북 선택, 반응·일기·날짜·사진·나만 보기 숨김.
  저장 = POST /api/curation(운영자 재확인): findOrCreateBook → books.operator_groups 더하기(지우지 않음)·operator_density(고른 경우만)·is_board_book(켰을 때만) + book_topics(operator, 세부면 상위도, 중복 무시) → fillMissingBookInfo → revalidateFeed. posts 안 만듦(책장·통계·기록 수에 안 섞임).
  저장 뒤 폼 전체 비우고 맨 위 '‘제목’을 큐레이션에 넣었어요 · 책 보기'. ※ data 탭 스크립트는 시기를 바꿔 넣기(교체), 화면은 더하기.

## 2026.12.30 소개 페이지 /about (지시서 소개페이지_작업묶음/WORK_ORDER.md, 디자인 about.html 확정)
- [5장 또는 새 절] src/app/about(page.tsx·about.module.css·pretendard.woff2·logo.png(wt/store 1024 원본)·home.webp·shelf.webp), components/about/AboutButtons. 로그인 없이, 하단 탭 바 없음(시안대로), 상단 앱 띠 숨김(AppBanner HIDDEN_PATHS).
  문구·색·간격은 시안 그대로('300명 가까운'→'300명이 넘는'만). Pretendard는 next/font/local로 이 페이지만. force-dynamic(요청마다 UA).
- 스토어 버튼(Step 2-1, 애플 2.3.10): 서버 UA → ios-app(BookgardeningApp)=둘러보기만 / ios(iPhone·iPad·iPod)=App Store만(이중 안전장치, Google Play는 HTML에 없음) /
  android=화면에서 isInAndroidApp(판별 전 자리 비움)→앱이면 둘러보기만, 아니면 Google Play만 / desktop=둘 다, 단 맥 UA+터치(아이패드 사파리)면 App Store만(운영자), 안드로이드 앱 표시가 있으면 앱.
- 들어오는 길: 마이 하단 '책육아정원 소개'(이용가이드 옆), 로그인 시트 '둘러보기 계속하기' 아래 '책육아정원이 뭔가요?'(운영자). 사이트맵 /about. title·description 지시서 값.
- 확인: 360·390·430 넘침 없음, 높이 6,315/6,258/6,226px. 서버 HTML 기기별 버튼 확인. 실기기(iOS 앱·안드로이드 앱)는 운영자.

## 2026.12.31 첫 방문 튜토리얼 ① 홈 튜토리얼 + 띄우는 조건 + 옛 배너 정리 (지시서 튜토리얼_작업묶음/WORK_ORDER.md 2·3·7절, 디자인 source/*.dc.html)
- [5.1 안내 팝업 문단 대체] 옛 OnboardingModal·WelcomeFromUrl(layout.tsx)·/onboarding ?welcome=1 삭제. ONBOARDING_SLIDES·public/onboarding/*는 이용 가이드가 쓰므로 유지.
- components/tutorial: HomeTutorialGate(홈 page.tsx에서 who·onboardedPending·replay·blocked·isLoggedIn) → 조건 맞을 때만 HomeTutorial 동적 로드. GroupTutorialSheet(/group 더보기 화면 아래쪽 종이, aria-modal 없음).
  조건: 비회원 = bg:tutorial-seen·chaekugajungwon_onboarding_v1 둘 다 없을 때 / 회원 = onboarded_at 비어 있고 기록 0건·기기 기록 없을 때 / 비회원 때 본 사람이 가입 = 안 띄우고 POST /api/onboarding만 / 다시 보기 /?tutorial=1(가이드 맨 위 '홈 사용법 다시 보기').
  ?login·cat·tags 주소면 안 띄움, 스플래시 뒤, 띄우는 날 bg:stats-seen=오늘(lib/siteStatsSeen·kstDate 공용). 봤음 = 환영 카드 버튼/닫기 때(localStorage + 회원 POST).
- 흐름: 환영 → 1 시기(표적 data-tour=group, 더보기 알약) → 더보기 화면(sessionStorage bg:tutorial-step=group, 다음/‹ 홈=home-2, 뒤로 가기=1단계 다시, 책·다른 탭 클릭=끝) → 2 주제(topics) → 3 검색(search) → 4 기록하기(record-tab) → 회원 /recommend/create, 비회원 로그인 시트.
  표적은 getBoundingClientRect로 매번(구멍=box-shadow), 종이 #2F4526, 뒤로 가기=이전 단계(history 한 칸, LibraryRegionSheet 방식), 스크롤 잠금·초점 순환, 높이 부족 시 시기 그림 숨김→예시 카드 축소→책장 축소, 종이 안 스크롤.
- GA: tutorial_start{who} tutorial_step{step} tutorial_skip{step} tutorial_complete{action} (lib/ga track).
- 확인(개발 서버 390·430): 비회원 전체 흐름, 더보기 뒤로 가기→1단계, 2단계 뒤로 가기→1단계, 건너뛰기, ?cat= 차단, 옛 배너 키 차단, 다시 보기. 회원 흐름·실기기는 운영자.
- Codex 점검 2회(7건, 모두 반영): 더보기 건너뛰기 때 이동 표시 보존 / 닫힌 뒤 남은 측정 프레임이 스크롤을 다시 잠그던 것 / sessionStorage 못 쓰면 더보기 없이 2단계로 / 더보기에서 링크를 '눌렀을 때'가 아니라 '실제로 화면이 바뀌었을 때' 끝내기(새 탭·보조키 클릭 제외) /
  진행 중이어도 ?login= 등 막는 주소면 접기(더보기→기록하기 탭→로그인 시트) / 종이 최소 높이 300px(가로 모드 844×390에서 버튼이 안 보이던 것) / 대화상자 자체에서 Shift+Tab이 뒤 화면으로 새던 것.
- 360×640: 2단계 compact(책갈피 44px·글자 26/15/17px)로 버튼까지 한 화면. 실서비스용 빌드(next start)에서 360·390·430·844×390 확인.
- 홈 첫 로딩 스크립트(로컬 production 빌드): 11개 0.93MB — 튜토리얼 본체는 띄울 때만 받음(dynamic). master 기준선은 로컬 빌드가 안 돼(Turbopack이 junction node_modules 거부) 미측정.

## 2026.12.31 첫 방문 튜토리얼 ② 첫 기록 화면 (WORK_ORDER 4절, 시안 source/R1·R2·R3)
- 대상 = 기록 0건인 사람의 새 기록(수정·또 읽었어요·큐레이션은 그대로). 옛 '첫 기록 안내 팝업'(showFirstGuide, 2026.11.05) 삭제.
- 책 고르기 전 = 책 찾기만: '오늘 아이와 / 어떤 책을 읽었나요?' + 바코드 카드(카메라 되는 기기만, 카드 전체가 '찍기') + '책이 옆에 없다면' 검색칸(같은 검색칸·자동완성·바코드 재사용) + 단행본 안내. ?book=이면 건너뜀, ?query=는 검색어 채운 채 이 화면(운영자 결정).
- 책 고른 뒤 = 헤더 아래 고정 진행 표시(시기·반응·글밥량·주제·일기, 채우면 #C6D6AE+체크, '다섯/네/…가지만 (더) 남기면 끝나요' → '다 됐어요…'). 판정은 저장 검사와 같은 조건(일기 isDiaryLongEnough, 주제 목록 못 불러오면 완료). 입력칸은 그대로.
- 첫 기록 완료(myOrdinal===1) = components/record/FirstRecordDoneScreen: 일기 날짜 주(일~토) 카드에 표지가 내려앉음(동작 줄이기면 정지), '첫 기록이 / 캘린더에 놓였어요', 'N번째 기록이에요', [내 캘린더에서 보기](/mypage?calendar=YYYY-MM — 마이페이지가 그 달을 열도록 함)/홈으로. 금·토 기록은 카드를 왼쪽으로 밀어 그 날이 보이게. GA first_record_saved.
- 개발 확인용: /recommend/create?firstPreview=1(로그인 없이 첫 기록 흐름, 저장 안 됨) · ?donePreview=first&date=YYYY-MM-DD.
- Codex 3건 → 반영 3: 금·토 칸이 화면 밖 / ?calendar= 마이페이지 미반영 / 책을 지우고 다시 칠 때 검색칸 초점 끊김. (기존 lint 오류 2건 — 검색 디바운스 setState·마이 Date.now()는 이번 변경 아님, 그대로.)
- 2026.12.31 운영자: firstPreview·donePreview를 Vercel 미리보기(*.vercel.app)에서도 열리게(lib/devPreview isDevPreviewHost — 실서비스 도메인은 계속 닫힘). 운영자 계정은 기록이 있어 첫 기록 화면을 미리보기로 확인해야 해서.

## 2026.12.31 첫 방문 튜토리얼 ③ 마이 캘린더 안내 · 첫 저장 알림 · 정리 (WORK_ORDER 5~7절)
- 2안 확정(운영자): 첫 기록 책 찾기·완료 화면은 기존 폼 톤(제목 22px, 바코드 카드 올리브 bg-main 196px, 검색은 기존 흰 카드 / 완료 배경 아이보리·흰 카드·올리브 버튼).
- 마이 캘린더(components/mypage/ReadingCalendar): ?calendar=YYYY-MM이면 그 달 + 캘린더 위치로 스크롤(scrollIntoView prop). 기록 1건이고 안 닫았으면 날짜 그리드 아래 살구색 쪽지 '날짜를 누르면 그날 기록이 열려요'(꼭지 = 그 날짜 요일 칸, 그 달에서만) — 닫기·날짜 누르면 끝(bg:calendar-tip). 책장·읽고 싶은 책은 그대로.
- 첫 저장 알림(components/BookmarkButton wishTip — 책 페이지·기록 상세만, 마이 담기 시트 제외): 이 기기 첫 저장 성공 때 한 번(bg:wish-tip) 짙은 초록 띠 '읽고 싶은 책에 담았어요 · 보러 가기 ›'(/mypage#wish — 그 섹션 id), 하단 탭(data-tab-bar) 위 4초, 해제 땐 없음. lib/tips.ts.
- /guide '홈 사용법 다시 보기'는 ①에서. /invite 경로 없음(튜토리얼은 홈에서만 뜸). ONBOARDING_SLIDES·public/onboarding 유지.
- 확인: 임시 페이지(커밋 안 함)에서 쪽지·꼭지 위치·닫기/날짜 누르기 후 재방문 안 뜸, 저장 토스트 위치(탭 위 72px)·4초 뒤 사라짐·키 기록. 실제 마이페이지·책 페이지는 로그인 계정으로 운영자 확인.
- Codex 2건 → 반영 2: 4초 안에 저장 해제하면 알림도 거둠 / 응답 전에 화면을 떠났으면 '봤음' 안 남김. check-overlap: layout.tsx(공용 — Step 0에서 승인된 WelcomeFromUrl 제거)·TopicFilterBar.tsx(taxonomy 담당 — data-tour 속성 한 줄) 합칠 때 알림.

## 2026.12.31 운영자 피드백 2건 (배포 후)
- 튜토리얼이 늦게 뜸(실서비스 측정: 들어온 뒤 3~4초 — 스플래시 1.65초 + 본체 코드 받기): HomeTutorialGate가 띄우기로 정하는 즉시 본체를 미리 받아 둠(import 선호출) → 스플래시 끝나면 바로.
- 첫 기록 진행 표시 '다섯 가지만 남기면 끝나요'+5칸 삭제(운영자: 할 게 많아 보임) → 입력칸을 순서대로 하나씩: 지금 차례인 칸에만 올리브 테두리(-mx-2 border-2, 자리 고정), 채우면 ✓ 표시 + 다음 칸으로 테두리 이동·가운데로 스크롤, 다 채우면 '기록 남기기' 버튼에 링. data-step 0~4·submit.
- Codex 2건 → 반영 2: 일기 입력 중 5자가 되어도 저장 버튼으로 스크롤하지 않음(키보드) / 미리 받기 실패 무시.
- 시기는 여러 개라 첫 시기를 누르면 테두리가 1초 머물고(다른 칸 누르면 즉시) '여러 개 선택할 수 있어요'에 밑줄 모션(StepHint.module.css, 동작 줄이기면 정지). 운영자 결정 1초.
- Codex 1건 → 반영: 머무는 판단을 효과가 아니라 렌더 중에(이전 stepKey 비교) — 머물기 전 다음 칸으로 한 번 스크롤했다 돌아오던 튐 제거(확인: 첫 시기 누른 뒤 0.4초 스크롤 0회, 1초 뒤 한 번).

## 2027.01.01 '책 정보 보기' 예스24 링크 휴대폰에서 모바일 주소로 (data 탭 요청)
- 저장된 주소(books.source_url)·서버 HTML은 그대로. 휴대폰(iPhone·iPad·Android UA, 아이패드 사파리=맥 UA+터치)에서 누르는 순간 a.href를 https://m.yes24.com/goods/detail/{번호}로 바꾸고 브라우저 기본 동작(새 창)에 맡김 — components/book/SourceLink + lib/yes24Mobile(toYes24Mobile: www.yes24.com/product/goods/숫자 모양만, 그 외 null).
- 적용: 책 페이지·기록 상세·정원 소식 책 카드(같은 링크). PC는 그대로. 확인(개발 서버): iPhone UA 클릭 → href 모바일 주소·기본 동작 유지 / PC UA 변화 없음. m.yes24 200(272KB) vs www 405KB.
- Codex 1건 → 반영: window.open(noopener)은 성공해도 null이라 폴백이 같은 창까지 이동시킴 → href만 바꾸는 방식으로.

## 2027.01.01 /admin/curation 수정·삭제 + 기록 생긴 책 숨기기 (data 탭 요청)
- 목록: 지우지 않은 기록이 1건이라도 있는 책은 뺌(큐레이션 정보는 그대로). 기록 수·내 기록·?sort=many 삭제, 정렬=등록순(운영자 주제 최근 등록 → 제목). 머리글 '기록 없는 N권 · 전체 큐레이션 M권'(빼면 즉시 갱신).
- components/admin/CurationList: 책마다 [수정](펼침 — 추천 시기 6칩 다중·1개 이상 아니면 저장 막음 / 글밥량 0~5·비우기 / 주제 = 현재 칩(누르면 빼기) + '+ 주제 고르기'(기록하기 TopicSheet 재사용), 주제 0개면 '홈에 안 나와요' 안내만) [삭제](confirm '○○을 큐레이션에서 뺄까요? 책 정보와 기록은 그대로 남아요.'). 수정=선 버튼, 삭제=붉은 글자, 저장만 올리브. 저장·삭제 중엔 다른 책 버튼 잠금.
- API /api/curation/[bookId]: PATCH(groups 라벨·density null|0~5·tags slug → resolveTagPicks로 상위 주제 포함, book_topics는 operator 행만 넣고 빼기 — 'parent' 행·숨긴 주제 행은 안 건드림) / DELETE(operator_groups '{}'·density null·operator 주제 행 삭제). getIsOperator 가드, 서비스 키 없음, revalidateFeed.
- Codex 4건 → 반영 3·부분 1: 최종 주제 조회 실패 시 빈 목록으로 덮던 것(tags 생략) / 저장 중 다른 책 편집 전환 / 머리글 숫자 갱신 — 반영. 트랜잭션(P1)은 supabase-js에 없고 DB 함수는 data 탭 영역 → 실패해도 잃는 게 없는 순서(주제 넣기→빼기→시기, 삭제는 주제→시기)로 바꾸고 중간 실패 시 '다시 저장' 안내 + 바뀐 게 있으면 캐시 비움. 원자성이 꼭 필요하면 data 탭이 RPC(curation_update)를 만들어 주면 전환.
- 확인: 임시 페이지(커밋 안 함)에서 펼침·시기 토글·주제 시트(가족→엄마)·저장 PATCH 본문·삭제 DELETE 호출. 실제 DB 값 대조는 data 탭.
