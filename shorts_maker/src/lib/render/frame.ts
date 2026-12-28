import type { Graphic, Style } from '../domain'

// 편집 화면의 미리보기와 최종 영상이 함께 쓰는 순수 함수. node·DOM을 쓰지 않는다.

export type FrameInput = {
  layer: 'graphic' | 'overlay'
  graphic?: Graphic
  caption: string
  emphasis: string[]
  style: Style
  channelName: string | null
  badge: '자료화면' | null
  watermark: boolean
  /** 자막이 나타난 뒤 지난 시간 */
  tMs: number
  /** 장면이 시작된 뒤 지난 시간. 그래픽은 장면에서 한 번만 움직인다. 생략하면 tMs */
  sceneMs?: number
}

const ENTER_MS = 400
const INK = '#101114'
const PAPER = '#f6f4ee'

const esc = (s: string) => s.replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`)
const progress = (ms: number) => 1 - (1 - Math.min(1, Math.max(0, ms / ENTER_MS))) ** 3

function emphasize(text: string, words: string[]): string {
  const list = words.filter(w => w.trim()).sort((a, b) => b.length - a.length)
  if (!list.length) return esc(text)
  const re = new RegExp(`(${list.map(w => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})`, 'g')
  return text.split(re).map((part, i) => (i % 2 ? `<em>${esc(part)}</em>` : esc(part))).join('')
}

/** 글자 폭을 어림해 상자에 들어가는 가장 큰 글자 크기를 고른다. */
function fitSize(text: string, width: number, height: number, max: number, lineHeight = 1.25): number {
  let em = 0
  for (const ch of text) em += /[a-z0-9.,:;'"!\-/ ]/.test(ch) ? 0.62 : 1
  for (let size = max; size > 16; size -= 2) {
    const perLine = Math.max(1, Math.floor(width / size) - 0.5)
    if (Math.ceil((em * 1.12) / perLine) * size * lineHeight <= height) return size
  }
  return 16
}

function inkOn(hex: string): string {
  const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255)
  return 0.299 * r + 0.587 * g + 0.114 * b > 0.55 ? INK : '#ffffff'
}

function graphicHtml(g: Graphic): string {
  const t = (cls: string, text: string, h: number, max: number, w = 820) =>
    `<div class="${cls}" style="font-size:${fitSize(text, w, h, max)}px">${esc(text)}</div>`
  switch (g.layout) {
    case 'title':
      return t('g-heading', g.heading, 690, 150)
    case 'number':
      return t('g-value', g.value, 400, 300) + t('g-label', g.label, 250, 72)
    case 'quote':
      return `<div class="g-mark">“</div>${t('g-quote', g.quote, 440, 92)}${t('g-by', g.by, 90, 48)}`
    case 'list':
      return g.items.map((item, i) =>
        `<div class="g-item"><span>${i + 1}</span>${t('g-text', item, 140, 72, 690)}</div>`).join('')
  }
}

const CSS = `
*{box-sizing:border-box;margin:0;padding:0}
html,body{width:1080px;height:1920px;overflow:hidden;background:transparent}
body{font-family:'Pretendard Shorts',sans-serif;word-break:keep-all;overflow-wrap:anywhere;-webkit-font-smoothing:antialiased}
.frame{position:absolute;inset:0;overflow:hidden}
.bg{position:absolute;inset:0}
.bg::after{content:'';position:absolute}
.bg-title{background:var(--accent)}
.bg-title::after{left:0;right:0;bottom:0;height:900px;background:${INK};clip-path:polygon(0 180px,100% 0,100% 100%,0 100%)}
.bg-number{background:${INK}}
.bg-number::after{width:1500px;height:1500px;left:-210px;top:-60px;border-radius:50%;border:3px solid var(--accent);opacity:.35}
.bg-quote{background:${PAPER}}
.bg-quote::after{left:0;right:0;bottom:0;height:860px;background:${INK};border-top:16px solid var(--accent)}
.bg-list{background:color-mix(in oklab,var(--accent) 16%,${INK})}
.bg-list::after{left:0;top:0;bottom:0;width:28px;background:var(--accent)}
.graphic{position:absolute;left:90px;width:828px;top:340px;height:710px;display:flex;flex-direction:column;justify-content:center;line-height:1.25;font-weight:800;letter-spacing:-.03em}
.g-title{color:var(--ink)} .g-heading{font-weight:900}
.g-number{color:#fff;gap:20px}
.g-value{color:var(--accent);font-weight:900;font-variant-numeric:tabular-nums;letter-spacing:-.05em}
.g-label{font-weight:700}
.g-quote-l{color:${INK};gap:18px}
.g-mark{font-size:220px;height:110px;line-height:1;font-weight:900}
.g-by{font-weight:600;opacity:.65}
.g-list{color:#fff;gap:28px}
.g-item{display:flex;align-items:center;gap:32px}
.g-item span{flex:none;width:84px;height:84px;border-radius:50%;background:var(--accent);color:var(--ink);display:grid;place-items:center;font-size:48px;font-weight:900}
.g-text{flex:1;min-width:0}
.cap-zone{position:absolute;left:162px;width:756px;top:1085px;height:345px;display:flex;align-items:center;justify-content:center;text-align:center}
.caption{max-width:100%;line-height:1.25;font-weight:900;letter-spacing:-.03em;color:#fff;white-space:pre-wrap}
.caption em{font-style:normal;color:var(--accent)}
.c-bold{paint-order:stroke fill;-webkit-text-stroke:14px ${INK};text-shadow:0 8px 24px rgba(0,0,0,.45)}
.c-box{background:${INK};padding:22px 34px;border-radius:20px}
.c-outline{paint-order:stroke fill;-webkit-text-stroke:16px ${INK};color:var(--accent)}
.c-outline em{color:#fff}
.c-highlight{background:var(--accent);color:var(--ink);padding:18px 32px}
.c-highlight em{color:inherit;text-decoration:underline;text-decoration-thickness:8px;text-underline-offset:10px}
.channel,.badge{position:absolute;top:244px;font-size:34px;font-weight:700;color:#fff;background:rgba(16,17,20,.72);padding:10px 20px;border-radius:12px;line-height:1.3;white-space:nowrap}
.channel{left:90px;max-width:520px;overflow:hidden;text-overflow:ellipsis}
.badge{right:162px;font-weight:500}
.watermark{position:absolute;left:0;right:0;top:880px;text-align:center;font-size:84px;font-weight:800;color:#fff;opacity:.5;transform:rotate(-18deg);-webkit-text-stroke:3px ${INK};paint-order:stroke fill}
`

export function frameShell(fontUrl: string, body = ''): string {
  return `<!doctype html><html lang="ko"><head><meta charset="utf-8"><style>@font-face{font-family:'Pretendard Shorts';src:url('${fontUrl}') format('woff2');font-weight:45 920}${CSS}</style></head><body>${body}</body></html>`
}

export function frameBody(f: FrameInput): string {
  if (!/^#[0-9a-fA-F]{6}$/.test(f.style.accent)) throw new Error('강조색 형식이 올바르지 않습니다.')
  const p = progress(f.tMs)
  const gp = progress(f.sceneMs ?? f.tMs)
  const g = f.layer === 'graphic' ? f.graphic : undefined
  const cls = g?.layout === 'quote' ? 'g-quote-l' : `g-${g?.layout}`
  const pad = f.style.caption === 'box' || f.style.caption === 'highlight' ? 70 : 20
  const size = fitSize(f.caption, 756 - pad, 345 - pad, 96)
  return `<div class="frame" style="--accent:${f.style.accent};--ink:${inkOn(f.style.accent)}">`
    + (g ? `<div class="bg bg-${g.layout}"></div><div class="graphic ${cls}" style="opacity:${gp.toFixed(3)};transform:translateY(${((1 - gp) * 60).toFixed(1)}px)">${graphicHtml(g)}</div>` : '')
    + (f.channelName ? `<div class="channel">${esc(f.channelName)}</div>` : '')
    + (f.badge ? `<div class="badge">${esc(f.badge)}</div>` : '')
    + (f.caption ? `<div class="cap-zone"><div class="caption c-${f.style.caption}" style="font-size:${size}px;opacity:${p.toFixed(3)};transform:translateY(${((1 - p) * 36).toFixed(1)}px) scale(${(0.9 + p * 0.1).toFixed(3)})">${emphasize(f.caption, f.emphasis)}</div></div>` : '')
    + (f.watermark ? '<div class="watermark">미리보기 · 업로드 금지</div>' : '')
    + '</div>'
}

export const frameHtml = (f: FrameInput, fontUrl: string) => frameShell(fontUrl, frameBody(f))
