// 엑셀 단축키. 목록 하나로 동작과 도움말을 함께 만든다.
(function (XL) {
  'use strict';
  const { h } = XL, MAC = /Mac|iP/.test(navigator.platform);
  const NAMED = { NumpadAdd: 'Plus', NumpadSubtract: 'Minus', NumpadMultiply: 'Star', NumpadEnter: 'Enter' };
  // 한글 자판 상태에서도 같은 키로 보도록 글자가 아닌 자판 위치를 쓴다
  const nameOf = e => { const c = e.code || ''; return /^Key[A-Z]$/.test(c) ? c[3] : /^Digit\d$/.test(c) ? c[5] : NAMED[c] || (/^(Minus|Equal|Backquote|Semicolon|Quote|Period|Slash|Space|BracketLeft|BracketRight)$/.test(c) ? c : e.key === ' ' ? 'Space' : e.key); };
  const idOf = e => (e.ctrlKey || e.metaKey ? 'C+' : '') + (e.altKey ? 'A+' : '') + (e.shiftKey ? 'S+' : '') + nameOf(e);
  const SHOW = { ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', Minus: '-', Equal: '=', Plus: '+', Star: '*', Backquote: '`', Semicolon: ';', Quote: "'", Period: '.', Slash: '/', BracketLeft: '[', BracketRight: ']', Escape: 'Esc' };
  const label = id => { const p = id.split('+'), k = p.pop(); return [...p.map(m => ({ C: MAC ? '⌘' : 'Ctrl', A: MAC ? '⌥' : 'Alt', S: 'Shift' })[m]), SHOW[k] || k].join('+'); };

  XL.installKeys = a => {
    const st = p => () => a.style(p), nf = f => st({ nf: f });
    // [묶음, 설명, 키(여러 개 가능), 동작, 편집 중 동작?]  동작이 없으면 도움말에만 나온다
    const L = [
      ['이동', '한 칸 이동 / 자료의 끝으로 이동', 'ArrowUp', null, null, '방향키 / {C}방향키'], ['이동', '행의 처음 / 시트의 처음', 'Home', null, null, 'Home / {C}Home'], ['이동', '자료의 마지막 셀', 'C+End'], ['이동', '한 화면 위아래', 'PageDown', null, null, 'Page Up / Page Down'],
      ['이동', '한 화면 왼쪽으로', 'A+PageUp', () => a.page(-1)], ['이동', '한 화면 오른쪽으로', 'A+PageDown', () => a.page(1)],
      ['이동', '이전 시트', ['C+A+PageUp', 'C+PageUp', ...(MAC ? ['A+ArrowLeft'] : [])], () => a.sheet(-1)], ['이동', '다음 시트', ['C+A+PageDown', 'C+PageDown', ...(MAC ? ['A+ArrowRight'] : [])], () => a.sheet(1)],
      ['이동', '셀 주소로 이동', ['F5', 'C+G'], a.goTo], ['이동', '선택한 셀이 보이게 스크롤', 'C+Backspace', a.reveal], ['이동', '선택 범위의 다음 모서리로', 'C+Period', a.corner], ['이동', '수식이 참조하는 셀로', 'C+BracketLeft', () => a.trace(true)], ['이동', '이 셀을 참조하는 수식으로', 'C+BracketRight', () => a.trace(false)],
      ['선택', '선택 범위 넓히기', 'S+ArrowUp', null, null, 'Shift+방향키 / {C}Shift+방향키'], ['선택', '선택 확장 모드 켜기와 끄기', 'F8', a.extendMode], ['선택', '열 전체', 'C+Space', () => a.whole('c'), null, 'Ctrl+Space'], ['선택', '행 전체', 'S+Space', () => a.whole('r')], ['선택', '표 전체, 한 번 더 누르면 시트 전체', 'C+A'], ['선택', '시트 전체', 'C+S+Space', () => a.whole('all'), null, 'Ctrl+Shift+Space'],
      ['선택', '현재 표', ['C+S+8', 'C+Star'], () => a.whole('region')], ['선택', '활성 셀만 남기기', 'S+Backspace', a.collapse], ['선택', '선택 범위 안에서 다음 칸으로', 'Tab', null, null, 'Enter / Tab'],
      ['편집', '셀 고치기', 'F2'], ['편집', '셀 안에서 줄 바꿈', 'A+Enter'], ['편집', '선택 범위 전체에 같은 값 입력', 'C+Enter', null, a.commitFill], ['편집', '커서 뒤 글자 모두 지우기', 'C+Delete', null, a.delToEnd],
      ['편집', '실행 취소 / 다시 실행', 'C+Z', null, null, '{C}Z / {C}Y'], ['편집', '마지막 작업 반복', 'F4', a.repeat], ['편집', '복사 / 잘라내기 / 붙여넣기', 'C+C', null, null, '{C}C / {C}X / {C}V'], ['편집', '값만 붙여넣기', 'C+S+V'], ['편집', '선택하여 붙여넣기', 'C+A+V', a.pasteSpecial], ['편집', '아래로 / 오른쪽으로 채우기', 'C+D', null, null, '{C}D / {C}R'],
      ['편집', '오늘 날짜', 'C+Semicolon', () => a.stamp(false), () => a.stamp(false)], ['편집', '현재 시간', 'C+S+Semicolon', () => a.stamp(true), () => a.stamp(true)], ['편집', '위 셀의 수식 복사', 'C+Quote', () => a.above(false), () => a.above(false)], ['편집', '위 셀의 값 복사', 'C+S+Quote', () => a.above(true), () => a.above(true)], ['편집', '열에 있는 값에서 고르기, 필터 열기', 'A+ArrowDown', a.pick], ['편집', '찾기 / 바꾸기', 'C+F', null, null, MAC ? '⌘F / Ctrl+H' : 'Ctrl+F / Ctrl+H'], ['편집', '다음 찾기 / 이전 찾기', 'S+F4', () => a.find(1), null, `Shift+F4 / {C}Shift+F4`], ['', '', 'C+S+F4', () => a.find(-1)], ['', '', 'S+F5', () => a.openFind()],
      ['행과 열', '행이나 열 삽입', ['C+S+Equal', 'C+Plus'], () => a.rowCol(true)], ['행과 열', '행이나 열 삭제', 'C+Minus', () => a.rowCol(false)], ['행과 열', '행 숨기기', 'C+9', () => a.hide('r', true)], ['행과 열', '숨긴 행 표시', 'C+S+9', () => a.hide('r', false)], ['행과 열', '열 숨기기', 'C+0', () => a.hide('c', true)], ['행과 열', '숨긴 열 표시', 'C+S+0', () => a.hide('c', false)],
      ['서식', '셀 서식 창', 'C+1', a.formatDialog], ['서식', '굵게', ['C+B', 'C+2'], () => a.toggle('b')], ['서식', '기울임', ['C+I', 'C+3'], () => a.toggle('i')], ['서식', '밑줄', ['C+U', 'C+4'], () => a.toggle('u')], ['서식', '취소선', 'C+5', () => a.toggle('st')],
      ['서식', '일반 형식', 'C+S+Backquote', nf(null)], ['서식', '숫자 형식 (1,234)', 'C+S+1', nf('#,##0')], ['서식', '시간 형식', 'C+S+2', nf('AM/PM h:mm')], ['서식', '날짜 형식', 'C+S+3', nf('yyyy-mm-dd')], ['서식', '통화 형식', 'C+S+4', nf('"₩"#,##0')], ['서식', '백분율 형식', 'C+S+5', nf('0%')], ['서식', '지수 형식', 'C+S+6', nf('0.00E+00')], ['서식', '바깥쪽 테두리', 'C+S+7', () => a.borders('outer')], ['서식', '테두리 없애기', 'C+S+Minus', () => a.borders('none')],
      ['수식과 데이터', '자동 합계', 'A+Equal', a.autoSum], ['수식과 데이터', '함수 넣기', 'S+F3', a.insertFunction], ['수식과 데이터', '참조를 절대·상대로 전환 (편집 중)', 'F4', null, null], ['수식과 데이터', '수식 표시 켜기와 끄기', 'C+Backquote', a.showFormulas], ['수식과 데이터', '다시 계산', ['F9', 'S+F9'], a.recalc], ['수식과 데이터', '필터 켜기와 끄기', 'C+S+L', a.filter], ['수식과 데이터', '차트 넣기', ['A+F1', 'F11'], a.chart],
      ['파일과 화면', '새 시트', ['S+F11', 'A+S+F1'], a.addSheet], ['파일과 화면', '엑셀 파일로 저장', ['C+S', 'F12'], a.save], ['파일과 화면', '열기', 'C+O', a.open], ['파일과 화면', '인쇄', 'C+P', () => window.print()], ['파일과 화면', '메뉴 열기', 'S+F10'], ['파일과 화면', '도구 모음 접기와 펴기', 'C+F1', a.toggleTools], ['파일과 화면', '수식 입력줄 넓히기', 'C+S+U', a.tallBar, a.tallBar], ['파일과 화면', '단축키 목록', 'C+Slash', () => help(), () => help()],
    ];
    const nav = new Map(), ed = new Map(); for (const [, , ids, f, g] of L) for (const id of [ids].flat()) { if (f) nav.set(id, f); if (g) ed.set(id, g); }
    const keyText = x => x[5] ? x[5].replace(/\{C\}/g, MAC ? '⌘' : 'Ctrl+') : [x[2]].flat().map(label).join(' 또는 ');
    function help() {
      const q = h('input', { type: 'search', placeholder: '기능이나 키 검색', 'aria-label': '단축키 검색' }), box = h('div', { class: 'keys' }), d = h('dialog', { class: 'wide', 'aria-label': '단축키' }, h('h2', {}, '단축키'), q, box, h('div', { class: 'row' }, h('button', { class: 'btn main', onclick: () => d.close() }, '닫기')));
      const paint = () => { const w = q.value.toLowerCase().trim(), G = new Map(); for (const x of L) if (x[0] && (x[1] + ' ' + keyText(x)).toLowerCase().includes(w)) { if (!G.has(x[0])) G.set(x[0], []); G.get(x[0]).push(x); } box.replaceChildren(...(G.size ? [...G].map(([g, xs]) => h('section', {}, h('h3', {}, g), xs.map(x => h('div', { class: 'k' }, h('span', {}, x[1]), h('kbd', {}, keyText(x)))))) : [h('p', { class: 'note' }, '맞는 단축키가 없습니다.')])); };
      q.oninput = paint; paint(); d.addEventListener('keydown', e => e.stopPropagation()); d.addEventListener('close', () => { d.remove(); XL.refocus(); }); document.body.append(d); d.showModal(); q.focus();
    }
    return { help, has: id => nav.has(id), run(e, editing) { const f = (editing ? ed : nav).get(idOf(e)); if (!f) return false; e.preventDefault(); e.stopPropagation(); f(); return true; } };
  };
})(globalThis.XL = globalThis.XL || {});
