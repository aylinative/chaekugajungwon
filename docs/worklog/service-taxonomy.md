# 작업 기록 — service-taxonomy

CLAUDE.md에 넣을 내용을 여기에 적는다. 형식·규칙: docs/WORKTREE_RULES.md 4번.
master에 합칠 때 CLAUDE.md로 옮기고, 옮긴 항목에는 (반영됨 커밋번호)를 붙인다.

## 2026.12.05 — 주제 필터: 두 번째부터는 기록 있는 주제만 (반영됨 CLAUDE.md 8.1)
→ CLAUDE.md 8.1절 '필터 규칙' 줄 아래에 추가:
  ※ 2026.12.05 운영자: 주제를 하나 이상 고른 뒤에는 '지금 걸린 책에 붙은 주제'만 칩으로 남김(눌러도 책이 안 바뀌는 칩 숨김).
    첫 선택은 전부 보임. 고른 칩은 늘 보임. 계산 lib/topicDisplay availableSlugs(세부가 붙은 책이면 상위 주제도).
    홈: 서버(lib/feed getFeedData availableTags / availableTagsNotMine)가 홈 시기 섹션에 나오는 책 기준으로 계산,
      '내 기록 제외'(기본 켬)면 내 기록 책을 뺀 쪽 — FeedSections가 창 이벤트(EXCLUDE_MINE_EVENT)로 토글 상태를 알림.
      고른 뒤 서버 응답 전에는 주제 추가를 잠깐 막음(TopicFilterBar lockAdd — 연달아 눌러 0권 조합 방지, 빼기는 됨).
    시기 더보기(GroupBrowser): 지금 보이는 책(내 기록 제외 반영)으로 화면에서 계산.
  [알림] 담당 밖 파일 최소 수정: src/lib/feed.ts·feedShared.ts, src/app/page.tsx, components/feed/FeedSections.tsx·GroupBrowser.tsx (service-record 담당)
