// 도서관 찾기 3-2 ③ — 지역 대표 사이트 첫 화면에서 검색 폼(action·method·검색어 칸 이름)을 뽑는다. (읽기 전용)
// 실행: node scripts/library/probe-forms.mjs   (collect-libraries.mjs 먼저)
// 결과: data/library-forms.json
import fs from 'node:fs';

// 정보나루 목록에 없거나 대표 도메인이 통합 사이트가 아닌 지역 — 후보 주소를 직접 지정
export const OVERRIDES = {
  '서울 종로구': 'https://lib.jongno.go.kr/',
  '경기 양평군': 'https://www.yplib.go.kr/',
};

const areas = JSON.parse(fs.readFileSync('data/library-areas.json', 'utf8'));
const UA = 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131 Mobile Safari/537.36';

function forms(html, base) {
  const out = [];
  for (const m of html.matchAll(/<form\b([^>]*)>([\s\S]*?)<\/form>/gi)) {
    // 앞이 공백인 속성만(data-action 제외), 따옴표 없는 값도. &amp;는 풀어서
    const attr = (name, s) => {
      const v = s.match(new RegExp(`(?:^|\\s)${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i'));
      return v ? (v[1] ?? v[2] ?? v[3]).replace(/&amp;/g, '&') : undefined;
    };
    const inputs = [...m[2].matchAll(/<(?:input|select)\b([^>]*)>/gi)].map((i) => ({
      name: attr('name', i[1]), type: attr('type', i[1]) ?? 'text', value: attr('value', i[1]),
    })).filter((i) => i.name);
    let action = attr('action', m[1]) ?? '';
    try { action = new URL(action || base, base).href; } catch {}
    out.push({ method: (attr('method', m[1]) ?? 'GET').toUpperCase(), action, inputs });
  }
  return out;
}

const result = [];
for (const a of areas) {
  const key = `${a.sido} ${a.area}`;
  const home = OVERRIDES[key] ?? a.domains.find((d) => d.domain && !/sen\.go\.kr|goe\.go\.kr|blog\.naver|^-$|\(홈페이지/.test(d.domain))?.sample;
  if (!home) {
    console.log(key, '대표 사이트 후보 없음');
    result.push({ key, home: null, finalUrl: null, status: 'no-candidate', forms: [] });
    continue;
  }
  const row = { key, home, finalUrl: null, status: null, forms: [] };
  try {
    const res = await fetch(/^https?:/.test(home) ? home : `http://${home}`, { headers: { 'User-Agent': UA }, redirect: 'follow', signal: AbortSignal.timeout(15000) });
    row.status = res.status;
    row.finalUrl = res.url;
    const html = await res.text();
    row.forms = forms(html, res.url).filter((f) => f.inputs.some((i) => /keyword|kwd|query|search|word|srch|value/i.test(i.name) && /text|search|hidden/.test(i.type)));
  } catch (e) {
    row.status = String(e.cause?.code ?? e.message);
  }
  result.push(row);
  console.log(key, row.status, row.finalUrl, row.forms.map((f) => `${f.method} ${f.action} [${f.inputs.map((i) => i.name).join(',')}]`).join(' || ').slice(0, 300));
}
fs.writeFileSync('data/library-forms.json', JSON.stringify(result, null, 1));
