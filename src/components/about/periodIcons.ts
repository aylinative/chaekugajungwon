// 여섯 시기 그림(종이 오림 느낌) — 소개 페이지(/about)와 첫 방문 튜토리얼 1단계가 같은 SVG를 쓴다(시안 about.html·S1.dc.html 그대로)
export type PeriodIcon = { name: string; age: string; svg: string }

export const PERIOD_ICONS: PeriodIcon[] = [
  {
    name: '씨앗', age: '0~11개월',
    svg: '<ellipse cx="60" cy="109" rx="34" ry="8" fill="#8A6442"></ellipse><path d="M43 92c-5-17 8-33 25-31 13 2 17 14 9 21-6 5-9 6-10 13-1 11-20 12-24-3z" fill="#A65F3C"></path><path d="M50 82c1-7 7-13 15-13" fill="none" stroke="#D79A72" stroke-width="4" stroke-linecap="round"></path><path d="M28 109c10-9 54-9 64 0-12 7-52 7-64 0z" fill="#9B7350"></path>',
  },
  {
    name: '새싹', age: '12~18개월',
    svg: '<path d="M57 110c1-20 0-32 2-46h5c-2 14-1 28 0 46z" fill="#55753F"></path><path d="M61 68C40 70 25 58 24 38c22-2 36 9 37 30z" fill="#7FA05F"></path><path d="M62 72c-2-22 10-36 34-37 2 23-11 37-34 37z" fill="#5F8447"></path><path d="M32 45c10 4 19 11 27 21M88 43c-9 5-18 14-24 25" fill="none" stroke="#EDF2E1" stroke-width="2" stroke-linecap="round"></path>',
  },
  {
    name: '꽃잎', age: '19~30개월',
    svg: '<path d="M58 110V56h5v54z" fill="#55753F"></path><path d="M60 98c-16 1-25-6-27-19 16-1 26 6 27 19zM62 90c1-13 10-20 25-20 0 14-9 21-25 20z" fill="#6F9152"></path><g fill="#EFA6A8"><ellipse cx="60" cy="20" rx="12" ry="15"></ellipse><ellipse cx="60" cy="20" rx="12" ry="15" transform="rotate(72 60 40)"></ellipse><ellipse cx="60" cy="20" rx="12" ry="15" transform="rotate(144 60 40)"></ellipse><ellipse cx="60" cy="20" rx="12" ry="15" transform="rotate(216 60 40)"></ellipse><ellipse cx="60" cy="20" rx="12" ry="15" transform="rotate(288 60 40)"></ellipse></g><circle cx="60" cy="40" r="10" fill="#F6CE72"></circle>',
  },
  {
    name: '열매', age: '31~47개월',
    svg: '<path d="M55 110c2-16 2-26 1-40h9c-1 14-1 24 2 40z" fill="#6B5136"></path><path d="M24 62c-6-16 5-29 19-28 3-16 30-20 37-4 16-2 25 15 17 29-6 14-22 16-32 11-13 9-35 7-41-8z" fill="#7FA05F"></path><g fill="#D9573F"><circle cx="43" cy="55" r="8.5"></circle><circle cx="64" cy="38" r="8.5"></circle><circle cx="82" cy="57" r="8.5"></circle></g><path d="M43 47l3-5M64 30l3-5M82 49l3-5" stroke="#4B6A3C" stroke-width="2.5" stroke-linecap="round"></path>',
  },
  {
    name: '나무', age: '48개월~',
    svg: '<path d="M47 110c7-14 6-30 2-48h23c-5 18-5 34 3 48z" fill="#5A4630"></path><path d="M30 58C22 28 40 4 64 6c26 2 38 26 30 52z" fill="#6A8E4F"></path><path d="M8 62c-3-15 10-26 23-21 9-9 27-3 27 11 8 10 0 24-13 23-14 8-34 3-37-13z" fill="#83A463"></path><path d="M62 58c-2-14 12-23 24-17 12-4 24 6 22 18 4 12-6 21-17 18-13 5-29-3-29-19z" fill="#5F8447"></path>',
  },
  {
    name: '어른', age: '어른도 함께',
    svg: '<path d="M22 96h70v13H22z" fill="#4B6A3C"></path><path d="M26 99h66v7H26z" fill="#FFF7E6"></path><path d="M80 62c18-5 22 22 0 21v-7c10 1 9-10 0-8z" fill="#E98363"></path><path d="M32 54h50c1 24-3 42-14 42H46c-11 0-15-18-14-42z" fill="#E98363"></path><ellipse cx="57" cy="54" rx="25" ry="6" fill="#6E4A32"></ellipse><path d="M48 40c-6-8 6-11 0-20M65 40c-6-8 6-11 0-20" fill="none" stroke="#FFFFFF" stroke-width="4" stroke-linecap="round"></path>',
  },
]
