# 관리소장 키우기

19세대 빌라에서 9,500세대 대단지까지, 아파트 관리인 성장 전략 RPG (2D 도트, 맥/윈도우).

## 설치
- **맥**: `dist/AptManager-1.0.0-mac-universal.dmg`를 열고 앱을 응용 프로그램 폴더로 옮긴다. 개발자 서명이 없으므로 다른 맥에서 처음 열 때 막히면 `시스템 설정 → 개인정보 보호 및 보안 → 그래도 열기`를 누른다.
- **윈도우**: `dist/AptManager-1.0.0-win-setup.exe`를 실행한다. SmartScreen 경고가 뜨면 `추가 정보 → 실행`을 누른다.

## 조작
| 키 | 기능 |
|---|---|
| WASD / 방향키 / 클릭 | 이동 |
| Space | 민원 처리, 대화 |
| Tab | 민원대장 (직원에게 맡기기) |
| K | 능력 배분 |
| 1 / 2 | 커피 / 피로회복제 |
| Esc / F11 | 메뉴 / 전체 화면 |

## 진행
민원 해결 → 만족도, 레벨, 자격증 목표 달성 → 핵심 사건 해결 → 채용 제안서 → 더 큰 단지로 이직. 총 6개 단지.
하루가 끝날 때와 메뉴에서 저장된다. 저장 칸은 3개다.

## 개발
```
npm install
npm start          # 실행
npm test           # 규칙, 지도, 퍼즐, 밸런스 검사
npm run e2e        # 화면 자동 점검 (shots/ 에 화면 저장)
npm run dist:mac   # 맥 설치 파일
npm run dist:win   # 윈도우 설치 파일
```
- `src/js/data.js` 단지, 민원, 사건, 대사 / `sim.js` 규칙 / `map.js` 지도 / `mini.js` 미니게임 / `battle.js` 대화 / `art.js` 그래픽 / `game.js` 본편
- 글꼴: Galmuri (SIL OFL 1.1, `src/fonts/LICENSE.txt`). 그림과 소리는 모두 코드로 만든다.

## ETC
- d1c6d92e-0cab-43f3-952f-8f7bda72c13c

