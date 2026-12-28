# 스프레드시트 "모눈" Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:executing-plans (Native, 사용자가 바로 진행을 승인함).

**Goal:** 더블클릭으로 열리는 한국어 스프레드시트 프로그램.

**Architecture:** 화면과 무관한 엔진(수식, 서식, 모델, 파일 입출력)을 전역 `XL` 이름공간의 일반 스크립트로 만들고, 그 위에 캔버스 표와 DOM 편집기를 얹는다. 셀 객체는 변경하지 않고 교체하여 실행 취소 기록으로 쓴다.

**Tech Stack:** 의존성 없는 JavaScript, Canvas 2D, SVG, CompressionStream, IndexedDB, `node --test`.

**Spec:** `docs/superpowers/specs/2026-12-24-spreadsheet-design.md`

## Global Constraints
- `file://`에서 동작: ES 모듈, fetch, CDN 금지.
- 화면 문구는 한국어.
- 사용자 데이터는 `textContent`/캔버스/이스케이프로만 출력.
- git 저장소가 아니므로 커밋 단계 없음.

## Review Focus
1. 한글 IME로 셀에 바로 입력: 첫 글자가 분리되거나 사라지지 않는다.
2. CP949 CSV와 `010…` 전화번호: 글자가 깨지지 않고 앞의 0이 유지된다.
3. 참조 중인 행·열·시트의 삽입/삭제/이름 변경: 수식이 따라가고, 삭제되면 `#REF!`가 된다.
4. 수식 1만 개가 이어진 연쇄: 스택 오버플로 없이 계산된다.
5. 두 탭에서 동시에 열기: 자동 저장이 조용히 상대방 내용을 덮어쓰지 않는다.

## Tasks

### Task 1: 서식과 수식 엔진
Files: `js/format.js`, `js/formula.js`, `tests/formula.test.js`
Produces: `XL.parseInput(text)->{v,nf?}`, `XL.formatValue(v,nf)->{text,color?}`, `XL.compile(text)->{ast,deps,volatile}`, `XL.evaluate(ast,ctx)`, `XL.rewriteRefs(text,fn)`, `XL.shiftFormula(text,dr,dc)`, `XL.Err`
- [ ] 우선순위, 배열 연산, 함수, 날짜, 서식 테스트 작성 후 구현, `node --test tests/` 통과

### Task 2: 통합 문서 모델
Files: `js/model.js`, `tests/model.test.js`
Produces: `XL.Workbook` — `tx(fn)`, `undo()`, `redo()`, `input(sh,r,c,text)`, `insert/remove(sh,axis,at,n)`, `sort`, `fill`, `paste`, `merge`, `renameSheet`, `toJSON/fromJSON`
- [ ] 재계산, 순환 참조, 연쇄 1만 개, 구조 변경, 실행 취소 테스트 작성 후 구현, 통과

### Task 3: 파일 입출력
Files: `js/files.js`, `tests/files.test.js`
Produces: `XL.writeXlsx(wb)->Promise<Uint8Array>`, `XL.readXlsx(bytes)->Promise<Workbook>`, `XL.parseCSV`, `XL.toCSV`, `XL.decodeText(bytes)`
- [ ] 왕복, CP949, 차트 테스트 통과. openpyxl(임시 폴더)로 양방향 교차 확인

### Task 4: 화면
Files: `index.html`, `style.css`, `js/chart.js`, `js/grid.js`, `js/app.js`
- [ ] 실제 Chrome에서 CDP로 입력, 편집, 복사, 채우기, IME, 필터, 차트, 자동 저장을 확인하고 스크린샷 점검

### Task 5: 마무리
- [ ] `README.md` 작성, 전체 테스트 재실행, 독립 리뷰 1회 반영
