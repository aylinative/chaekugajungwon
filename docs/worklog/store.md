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

## 2026.11.27 — 새 앱 '책육아 정원' Play Console 설정 (자두 테스트 서비스 사용)
→ CLAUDE.md 앱스토어 항목에 추가:
    새 앱 ID 4974422323102035066. 앱 콘텐츠(개인정보·광고 없음·광고 ID 아니요·정부/금융/건강 없음·로그인 세부정보(testgarden83, 비밀번호는 운영자)·타겟층 만 18세+·데이터 보안=기존 앱 CSV 가져오기) 완료,
    스토어 등록정보(설명 동일, 아이콘·그래픽 AI 라벨, 스크린샷 5장)·카테고리 도서/참고자료·연락처 완료. 콘텐츠 등급은 IARC 약관 체크(운영자) 대기.
    비공개 테스트 트랙 '비공개 2차 자두'(Alpha는 Google 기본 트랙, 미사용): 국가 138개(러시아·벨라루스·인도네시아·베트남·이란·쿠바·중국·EU/EEA·영국·지브롤터·스위스 제외 — 개인정보법·등록 의무·제재),
    테스터 = 이메일 목록 '자두 테스터 20261030d'(자두 CSV 74계정, 파일 업로드), 의견 aylinative@gmail.com, 1 (1.0.0) 전체 출시 저장. 관리형 게시 사용 안 함 확인.
    자두 가이드: 테스터는 CSV 파일로만 등록, 게시 후 Android 참여 링크를 자두에 전달, 14일 중 AAB 업데이트 1회 이상 권장(TWA라 특히).
    2026.11.27 assetlinks.json(새 앱 kr.co.bookgardening.android, 지문 FD:FD:BD…00:F2·3B:5B:EA…5D:E5)만 master 1175f0d로 반영·배포 확인(파일만 가져옴, wt/store 전체 merge 아님).

## 2026.12.04 — Android '책육아 정원' 1.0.1(버전 코드 2) 업데이트 + 데이터 보안 GA4 반영
→ CLAUDE.md 앱스토어 항목에 추가:
    1.0.1 빌드(C:\bwbuild\android, 새 업로드 키 3B:5B:EA…5D:E5) → '비공개 2차 자두' 전체 출시, 출시 노트 5줄(나만 보기·주제 여러 개·내 기록 제외·정원 소식·화면 다듬음).
    데이터 보안: GA4(12/4 가동) 대응으로 '위치 > 대략적인 위치' 추가(수집만·공유 안 함·임시 아님·선택(수집 끄기 가능)·분석 목적) — 기존 CSV 5칸만 바꿔 가져오기.
    두 변경 함께 검토 전송(12/4). 테스트 의견 반영 기록 2차 칸 정리(docs/app-store/TEST_FEEDBACK_LOG.md).
    다음: 승인 확인 → 자두에 업데이트 알림(1회 피드백) → 사전 출시 보고서·vitals 확인 → 12/11 이후 프로덕션 신청.
