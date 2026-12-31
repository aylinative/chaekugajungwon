// 첫 방문 튜토리얼 상태 (2026.12.31, 지시서 튜토리얼_작업묶음/WORK_ORDER.md) — 브라우저 전용, 서버 API import 금지
// - 봤음: localStorage bg:tutorial-seen(이 기기). 옛 온보딩 배너 기록 chaekugajungwon_onboarding_v1도 '봤음'으로 침(비회원)
// - 진행 단계: sessionStorage bg:tutorial-step — 1단계에서 '더보기'로 시기 더보기 화면에 다녀오는 동안 이어 가기 위해
// - 저장소 접근은 모두 try/catch. 못 쓰면 이번 화면에서만 동작

export const TUTORIAL_SEEN_KEY = 'bg:tutorial-seen'
export const LEGACY_ONBOARDING_KEY = 'chaekugajungwon_onboarding_v1'
const STEP_KEY = 'bg:tutorial-step'
const NAV_KEY = 'bg:tutorial-nav' // 'home' = 홈 1단계에서 '더보기'로 넘어옴(돌아갈 때 router.back)

export type TutorialStep = 'home-1' | 'group' | 'home-2' | 'home-3' | 'home-4'
const STEPS: TutorialStep[] = ['home-1', 'group', 'home-2', 'home-3', 'home-4']

function read(storage: () => Storage, key: string): string | null {
  try {
    return storage().getItem(key)
  } catch {
    return null
  }
}
function write(storage: () => Storage, key: string, value: string) {
  try {
    storage().setItem(key, value)
  } catch {
    // 무시
  }
}
function remove(storage: () => Storage, key: string) {
  try {
    storage().removeItem(key)
  } catch {
    // 무시
  }
}
const local = () => window.localStorage
const session = () => window.sessionStorage

export const hasSeenTutorial = () => read(local, TUTORIAL_SEEN_KEY) === '1'
export const hasSeenLegacyOnboarding = () => read(local, LEGACY_ONBOARDING_KEY) === '1'
export const markTutorialSeen = () => write(local, TUTORIAL_SEEN_KEY, '1')

export function getTutorialStep(): TutorialStep | null {
  const v = read(session, STEP_KEY)
  return STEPS.includes(v as TutorialStep) ? (v as TutorialStep) : null
}
export const setTutorialStep = (step: TutorialStep) => write(session, STEP_KEY, step)
export const clearTutorialStep = () => remove(session, STEP_KEY)

export const markTutorialFromHome = () => write(session, NAV_KEY, 'home')

// 계정에 '안내 봤음' 기록(users.onboarded_at) — 실패해도 진행
export async function postOnboarded() {
  try {
    await fetch('/api/onboarding', { method: 'POST' })
  } catch {
    // 무시
  }
}

// 튜토리얼 끝(완료·건너뛰기·다른 화면으로 이탈) — 진행 기록 정리
export function endTutorial() {
  clearTutorialStep()
  remove(session, NAV_KEY)
}

type Router = { back: () => void; replace: (href: string) => void }

// 시기 더보기 화면에서 홈으로 — 홈에서 '더보기'로 넘어왔으면 뒤로 가기, 새로고침 등으로 이전 화면이 홈이 아니면 홈으로 바꿔치기
export function leaveGroupToHome(router: Router) {
  const fromHome = read(session, NAV_KEY) === 'home'
  remove(session, NAV_KEY)
  if (fromHome && window.history.length > 1) router.back()
  else router.replace('/')
}

// 더보기 화면의 '다음'·'‹ 홈' 공용 — 홈 2단계로 이어서
export function finishGroupStep(router: Router) {
  setTutorialStep('home-2')
  leaveGroupToHome(router)
}
