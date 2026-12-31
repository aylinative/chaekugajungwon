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
  (목록은 10개씩 + '더 보기' — 운영자 2026.12.01)
  □ [정원 소식] 책육아 글쓰기(붙여넣기 자동 정리·사진 news-images) — 내용 생기면(WORK_ORDER 4-1).

## 2026.12.15 — 정원 소식 사진
→ CLAUDE.md 정원 소식 절에 추가:
  ■ 사진(공지·책 소식 모두, 선택): 글쓰기 '사진' 칸 [사진 선택](여러 장) → 브라우저에서 긴 변 1600px·JPEG 80%로 줄여(위치 정보 제거, 투명 부분은 흰 바탕)
    news-images 버킷 posts/{uuid}.jpg에 바로 올림(lib/imageShrink, components/news/NewsPhotoPicker). 글당 10장, 사진마다 설명 60자(선택)·↑↓ 순서·삭제.
    저장: news_posts.blocks에 {type:'img', url, caption} — 본문 문단 다음 순서. 우리 버킷 주소만 받음(newsSave newsImagePath).
    표시: 상세 본문 바로 아래 본문 폭 가득·원본 비율, 설명은 작은 글씨, 누르면 전체 화면(좌우 넘기기, components/news/NewsPhotos).
    목록 썸네일은 첫 책 표지, 책이 없으면 첫 사진. 공유 미리보기(og:image)는 첫 사진(없으면 사이트 기본 이미지).
    파일 정리: 수정 저장 때 글에서 빠진 사진 파일을 서버가 지움 / 저장 전 삭제한 새 사진은 바로 지움.
    photos 칸 없이 온 수정 요청(예전 화면)은 기존 사진 유지. 글을 쓰다 그냥 나가면 올린 파일이 남을 수 있음(드묾, 정리 안 함).

## 2026.12.19 — 정원 소식 목록 카드 통일
→ CLAUDE.md 정원 소식 절 목록 설명 교체:
  ■ /news 목록: 공지도 책 소식과 같은 카드(운영자 — 한 줄 목록이라 눈에 안 띄어서). 고정 글 먼저·최신순, 10개씩 + 더 보기.
    썸네일 같은 자리·크기(56×80): 첫 책 표지 → 첫 사진(잘라서) → 확성기 칸. 전체 탭 공지 3개 한 줄·공지 모두 보기는 폐지.
    '책육아' 탭은 책육아 글이 1개 이상일 때만 보임(2026.12.19 운영자 — 첫 글이 올라오면 저절로 나타남).
    2027.01.01 운영자: '책육아' 탭은 2027-01-06 00:00(KST)부터 다시 닫음(news/page.tsx GUIDE_TAB_UNTIL) — 글은 '전체' 탭에 그대로.

## 2027.01.01 — 책육아 글쓰기 열림·본문 링크
→ CLAUDE.md 정원 소식 절에 추가:
  ■ 책육아 분류 글쓰기 열림(운영자 — '준비 중' 해제): 내용 + 사진 + 책(선택). 붙여넣기 자동 정리(WORK_ORDER 4-1)는 아직 없음.
  ■ 상세 본문 속 http(s) 주소는 눌리는 링크(새 창, components/news/LinkifiedText).
