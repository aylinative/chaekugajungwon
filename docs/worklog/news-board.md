# news-board 탭 작업 기록 (정원 소식)

작업 폴더: `C:\Users\김가현\orca\workspaces\chaekugajungwon\news-board` / 브랜치 `news-board`
기획: `docs/news-board/` (WORK_ORDER.md·README·시안·캡처). 아래는 master 합칠 때 CLAUDE.md에 옮길 내용.
※ CLAUDE.md 본 반영은 WORK_ORDER Step 5에서 정리본으로 다시 제안 예정.

## 2026.12.01 — 운영자 권한 보호 (보안)
→ CLAUDE.md 13.3절 마이그레이션 목록에 추가:
  supabase/20261201_news_board_guard_is_operator.sql — users.is_operator를 사이트 요청(anon·authenticated)으로 못 바꾸게 트리거
    (그전엔 로그인한 누구나 API로 자기 계정을 운영자로 바꿀 수 있었음 — 2026.12.01 실DB 확인·적용·차단 시험 완료. 악용 흔적 없음)
    운영자 지정은 지금처럼 Supabase 콘솔에서만.

## 2026.12.01 — 정원 소식 DB·글쓰기·목록·상세·홈 진입점
→ CLAUDE.md 13.3절 마이그레이션 목록에 추가:
  supabase/20261201_news_board_tables.sql — news_posts·news_post_books + RLS(읽기 모두·숨긴 글은 운영자, 쓰기 운영자) + news-images 버킷 (적용 완료)
→ CLAUDE.md 4장 운영자 예외 화면에 추가:
  (4) /admin/news(정원 소식 관리 — 글쓰기·수정·숨김/복구). 마이페이지 운영자 링크 '정원 소식'.
→ CLAUDE.md 새 절(정원 소식) 요지:
  ■ 운영자가 올리는 게시판. 분류 공지/책 소식/책육아(책육아 글쓰기는 내용 생기면 — 붙여넣기 정리·사진).
  ■ 책 소식(운영자 확정 2026.12.01): 이벤트 링크는 이용자에게 보이지 않음. 운영자가 알라딘·예스24 이벤트·상품 링크를 넣으면
    서버가 한 번 페이지를 읽어 책 목록을 보여주고(lib/newsSource), 체크한 책만 상품 페이지 ISBN → 우리 책 검색으로 찾아 넣음.
    링크 없는 신간은 책 이름 검색으로. 책마다 한 줄 소개 40자(휴대폰 2줄). 출처는 '출처 표기' 체크박스(서점 큐레이션일 때) — 문구 자동.
    → 원래 작업지시서의 링크 카드·종료 감지·하루 1회 확인·복귀 저장 안내·클릭 측정은 만들지 않음(이벤트가 끝나도 책 카드는 남음).
  ■ 이용자 화면: /news(탭 전체·공지·책 소식·책육아, 공지는 맨 위 한 줄, 카드 썸네일 = 첫 책 표지 1장 + '📚 책 N권'),
    /news/[id](책 카드: 표지·제목·저자·출판사·책 정보 보기·한 줄 소개 + [기록하기]→/recommend/create?book= [저장하기]→기존 저장,
    기록한 책이면 [내 기록 보기]·'읽은 책'). 공유 = 기존 ShareButton. og:image = 사이트 기본 이미지.
  ■ 홈 진입점: 헤더 확성기 아이콘(FeedHeader → NewsHeaderLink, 마지막으로 목록 본 뒤 새 글이면 주황 점, 기기 기억 news:lastSeen),
    홈 한 줄 띠(운영자 '홈 상단 띠' 글 하나, 주제 필터 위, ×로 닫으면 그 글은 이 기기에서 다시 안 보임 news:stripClosed).
  ■ 홈 띠는 DB 유일 인덱스로 한 글만, 목록 고정은 2개까지(저장 API 확인).
  ■ 책 검색 코드를 lib/bookSearch(searchCatalog)로 분리 — /api/books/search와 정원 소식 공용.
→ CLAUDE.md 12장 저장 항목 보충: /api/books/[id]/bookmark도 '삭제한 기록'은 읽은 책으로 치지 않음(/api/bookmarks와 같은 기준으로 맞춤).
→ Deferred TODO 추가:
  (목록은 10개씩 + '더 보기', 전체 탭 공지는 최근 3개 + '공지 모두 보기' — 운영자 2026.12.01)
  □ [정원 소식] 책육아 글쓰기(붙여넣기 자동 정리·사진 news-images) — 내용 생기면(WORK_ORDER 4-1).
