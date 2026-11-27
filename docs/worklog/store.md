# 작업 기록 — store

CLAUDE.md에 넣을 내용을 여기에 적는다. 형식·규칙: docs/WORKTREE_RULES.md 4번.
master에 합칠 때 CLAUDE.md로 옮기고, 옮긴 항목에는 (반영됨 커밋번호)를 붙인다.

## 2026.11.18 — iOS 1.0.1(유니버설 링크) 심사 제출
→ CLAUDE.md 5.2절 '아이폰 유니버설 링크' 항목 끝에 추가:
    1.0.1 = 앱 브랜치 1ad435f(App.entitlements applinks:bookgardening.co.kr·www + SceneDelegate 주소 열기), Codemagic 빌드 #7.
    아이패드(아이폰 앱 호환 모드) 테스트에선 링크가 사파리로 열림 — 사이트 AASA·애플 CDN·팀 ID는 정상 확인, 아이폰 실기 미확인 상태로 제출(운영자 결정).
    ⚠️ 앱 ID 기능(Capabilities)을 바꾸면: Apple Developer에서 App Store 프로필 재생성(Edit→Save) +
       Codemagic 설정 Code signing identities → iOS provisioning profiles에서 옛 사본 삭제 후 Fetch(참조명 bookgardening_appstore).
       안 하면 IPA 빌드가 status 65로 실패(빌드 #5·#6).
    2026.11.18 심사 제출 완료: App Store Connect 버전 1.0.1 + 빌드 5, '이 버전에서 업그레이드된 사항' =
    "• 공유받은 책육아정원 링크를 누르면 앱에서 바로 열려요 / • 앱 사용 안정성을 개선했어요". 상태 '심사 대기 중'(최대 48시간), 승인 후 자동 출시.

## 2026.11.27 — Android 프로덕션 신청 거절(추가 테스트 필요) → 비공개 테스트 2차 준비
→ CLAUDE.md 15장 Deferred TODO [앱 전환 검토] 아래 또는 앱스토어 항목에 추가:
    11/27 Play 프로덕션 액세스 거절 — "앱에 추가 테스트가 필요". 12명·14일은 충족, 원인 = 테스트 품질(Play 버전이 11/10 1.0.0 이후 업데이트 0회, 트랙 의견 URL 비어 있음).
    조치: 의견 URL(건의·제보 구글폼) 등록, Android 2 (1.0.1) 빌드(Bubblewrap 프로젝트 C:\bwbuild\app + Gradle, 기존 업로드 키) → 비공개 테스트 Alpha 전체 출시, 검토 전송.
    다음: 운영자가 테스터 모집·등록 → 검토일(11/27)부터 12명↑ 14일 → 기간 중 업데이트 1회 이상(1.0.2) → 프로덕션 신청.
    절차·모집 글·안내문·신청 답변 초안: docs/app-store/ANDROID_CLOSED_TEST.md

## 2026.11.27 — Android 새 앱 '책육아 정원'(kr.co.bookgardening.android)으로 다시 시작 (운영자 결정)
→ CLAUDE.md 앱스토어 항목에 추가:
    같은 Play 계정에 새 앱으로 등록, 기존 앱(kr.co.bookgardening.app)은 비공개 테스트 중지(같은 계정에 같은 앱 둘을 출시하면 반복 콘텐츠·스팸 정책 위험 → 기존 앱은 출시하지 않음).
    새 업로드 키(alias upload, SHA256 3B:5B:EA…5D:E5) — 키·비밀번호는 앱스토어/플레이 스토어 패키지/책육아 정원 (kr.co.bookgardening.android)/ (git 제외, PC 밖 백업 필요).
    빌드: C:\bwbuild\android (Bubblewrap 생성 + Gradle), 1.0.0(버전 코드 1). 설정은 기존 앱과 같음(주소·색·세로·알림).
    public/.well-known/assetlinks.json에 새 패키지 + 업로드 키 지문 추가. ⚠️ Play 첫 업로드 뒤 '앱 서명 키' SHA-256을 콘솔(테스트 및 출시 → 앱 무결성)에서 확인해 같은 항목에 추가·배포해야 주소창이 안 뜸.
    iOS 번들 ID(kr.co.bookgardening.app)는 그대로.
    2026.11.27 기존 앱(kr.co.bookgardening.app) 비공개 테스트 Alpha 트랙 일시중지 → 검토 전송(상태 '검토 중'). 직전 1.0.1·의견 이메일 변경은 그 전에 승인·게시됨.
