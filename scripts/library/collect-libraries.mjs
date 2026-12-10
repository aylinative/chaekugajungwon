// 도서관 찾기 3-2 ①② — 정보나루 libSrch로 서울(11)·경기(31) 공공도서관 목록을 받아
// 주소의 시·군·구별로 묶고, 홈페이지 도메인별 도서관 수로 지역 대표 사이트를 고른다. (읽기 전용, DB 안 씀)
// 실행: node scripts/library/collect-libraries.mjs
// 결과: data/library-raw.json(원본 목록), data/library-areas.json(지역별 도메인 묶음)
import fs from 'node:fs';
import { AREAS } from './areas.mjs';

const env = fs.readFileSync('.env.local', 'utf8');
const KEY = (env.match(/^DATA4LIBRARY_(?:AUTH_)?KEY=(.*)$/m)?.[1] ?? '').replace(/["\r\s]/g, '');
if (!KEY) throw new Error('.env.local에 DATA4LIBRARY_KEY가 없어요');

const REGION = { 서울: '11', 경기: '31' };

async function fetchAll(region) {
  const out = [];
  for (let page = 1; ; page++) {
    const url = `http://data4library.kr/api/libSrch?authKey=${KEY}&region=${region}&pageNo=${page}&pageSize=500&format=json`;
    const res = await fetch(url);
    const json = await res.json();
    const libs = (json.response.libs ?? []).map((x) => x.lib);
    out.push(...libs);
    if (libs.length === 0 || out.length >= json.response.numFound) break;
  }
  return out;
}

// 주소 → 시·군·구 ('서울특별시 금천구 …' / '경기도 수원시 장안구 …')
function areaOf(sido, address) {
  const words = (address ?? '').trim().split(/\s+/);
  return AREAS[sido].find((a) => words.slice(0, 3).includes(a)) ?? null;
}

function domainOf(url) {
  if (!url || !/[a-z0-9]\.[a-z]/i.test(url)) return ''; // 홈페이지 없음·'-' 같은 대체값
  try {
    const u = new URL(/^https?:/.test(url) ? url : `http://${url}`);
    return u.hostname.replace(/^www\./, '');
  } catch {
    return '';
  }
}

const raw = {};
const areas = [];
for (const sido of ['서울', '경기']) {
  const libs = await fetchAll(REGION[sido]);
  raw[sido] = libs;
  console.log(`${sido}: ${libs.length}곳`);
  for (const area of AREAS[sido]) {
    const mine = libs.filter((l) => areaOf(sido, l.address) === area);
    const byDomain = {};
    for (const l of mine) {
      const d = domainOf(l.homepage) || '(홈페이지 없음)';
      (byDomain[d] ??= []).push({ name: l.libName, homepage: l.homepage, libCode: l.libCode });
    }
    const domains = Object.entries(byDomain)
      .map(([domain, list]) => ({ domain, count: list.length, sample: list[0].homepage, names: list.map((x) => x.name) }))
      .sort((a, b) => b.count - a.count);
    areas.push({ sido, area, total: mine.length, domains });
  }
  const unmatched = libs.filter((l) => !areaOf(sido, l.address));
  if (unmatched.length) console.log(`  주소에서 시·군·구를 못 찾음 ${unmatched.length}곳:`, unmatched.slice(0, 5).map((l) => l.address));
}

fs.mkdirSync('data', { recursive: true });
fs.writeFileSync('data/library-raw.json', JSON.stringify(raw, null, 1));
fs.writeFileSync('data/library-areas.json', JSON.stringify(areas, null, 1));
for (const a of areas) {
  console.log(`${a.sido} ${a.area} (${a.total}) ` + a.domains.slice(0, 4).map((d) => `${d.domain}:${d.count}`).join(' | '));
}
