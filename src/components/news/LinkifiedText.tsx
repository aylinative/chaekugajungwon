import { Fragment } from 'react'

// 정원 소식 본문 속 주소(http·https)를 눌리는 링크로 (2027.01.01 — 나눔 자료 'PDF 받기' 주소가 글자로만 보였음)
// 새 창으로 열어 정원 소식 화면은 그대로 둔다. 아이폰 앱에선 바깥 주소라 사파리로 열린다.
// 문장 끝 마침표·괄호 등은 주소에서 뺀다.
const URL_RE = /(https?:\/\/[^\s<>"']+[^\s<>"'.,;:!?)\]}」』'"])/g

export default function LinkifiedText({ text }: { text: string }) {
  const parts = text.split(URL_RE)
  return (
    <>
      {parts.map((part, i) =>
        i % 2 === 1 ? (
          <a
            key={i}
            href={part}
            target="_blank"
            rel="noopener noreferrer"
            className="break-all text-main underline underline-offset-2"
          >
            {part}
          </a>
        ) : (
          <Fragment key={i}>{part}</Fragment>
        )
      )}
    </>
  )
}
