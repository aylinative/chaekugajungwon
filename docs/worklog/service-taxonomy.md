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

## 2026.12.10 — 홈 시기 섹션에 큐레이션 책 섞기 + 태그 관리 '책 수' (운영자)
- 원인: 큐레이션(크리스마스 30권)은 섹션마다 기록 책 뒤라, 기록 책이 12칸을 다 채우는 시기에선 홈에 안 보였음.
- 홈 미리보기 12칸에서 4칸마다(4·8·12번째) 큐레이션 책 1권(lib/ranking interleaveCurated). '내 기록 제외'를 뺀 뒤에 끼움(FeedSections),
  서버(lib/feed)는 두 상태 모두의 12권을 정렬 순서대로 보냄. 시기 더보기는 기존대로(기록 책 뒤). ※ service-record 담당 파일(ranking·feed·FeedSections·admin/tags page) — 운영자 지시로 이 탭에서 수정.
- /admin/tags: '기록 N · 책 N'. 책 수 = 그 주제가 붙은 책(삭제 안 된 기록의 책 ∪ book_topics), 같은 책 1권. 주제 없는 기록은 안 셈.
  기존 '기록 N'이 post_tags 1,000행 제한에 걸려 잘리던 것(1,097행)도 끝까지 읽도록 수정. 조회 실패 시 '?' + 숨긴 태그 삭제 버튼 감춤.
- Codex 지적 2건 → 반영 2(조회 실패를 0으로 표시 / 내 기록 제외 뒤 큐레이션 위치 어긋남).
→ CLAUDE.md 6.2절 큐레이션 책 줄에 추가:
  홈 미리보기(12권)에선 4칸마다 큐레이션 1권(4·8·12번째, 내 기록 제외 뒤 적용, lib/ranking interleaveCurated, 2026.12.10 운영자) — 기록 책이 12칸을 채워 안 보이던 문제. 시기 더보기는 기록 책 뒤 그대로.
→ CLAUDE.md 4장 (3) 옆 /admin/tags 설명에 추가: 태그마다 '기록 N · 책 N'(책 = 기록의 책 ∪ book_topics, 중복 제외, 2026.12.10).
