# ORarchive 인계 문서

새 작업자가 이 프로젝트를 이어받기 위한 문서입니다. 작업 지침은 `CLAUDE.md`에, 기술 상세는 `README.md`에 있습니다.

## 1. 현재 상태
| 단계 | 내용 | 상태 |
|---|---|---|
| 0 | 프로젝트 뼈대, 디자인 토큰, GitHub Pages 배포 | ✅ 완료 |
| 1 | Google 로그인, 문서 자동 저장, 기기 간 동기화(오프라인·충돌·삭제 복구) | ✅ 완료, 사용자 테스트 통과 |
| 2 | 핸드아웃 스튜디오(블록 편집, 디자인 패널, 롤꾸 복사, JPG 저장) | ✅ 완료, 배포됨. 사용자 확인은 아래 참고 |
| 3 | 로그 에디터 (사이드바: 로그 아카이브 › 로그 목록 / Roll20 로그 편집 / 코코포리아 로그 편집) | ✅ Roll20 배포(2026-11-26), 코코포리아 배포(2026-11-29) |
| 4 | 캐릭터 시트 | ✅ 완료(2026-11-30): 4-1~4-4 + 룰 7종(크툴루 7판 · 인세인 구판 · 마기카로기아 · 더블크로스 3rd · 인세인 대형판 · 시노비가미 · 스트라토 샤우트 2026-12-06). 남은 룰은 나중에 |
| 5 | 공개 베타(보안 점검, 약관·개인정보 처리방침, 신고) | ✅ 완료(2026-11-30): 보안 점검 ✅(마이그레이션 0005 실행 완료) → 약관 · 처리방침 ✅(`/terms` · `/privacy`) → 신고 ✅(외부 구글 폼 https://forms.gle/mSqzyNNxQTj9pho47 — 공유 페이지 신고 버튼 · 약관 링크 줄 · 설정) → Safari 확인 ✅(사용자, 2026-11-30). 정식 시행일 2026-12-01, 베타 표시는 2026-12-05 에 뗌. 사이트 글의 "운영자"는 "관리자"로(2026-12-05). 운영 점검(구글 폼 메일 알림 · 점검 쿼리 저장 · Dependabot) 사용자 설정 완료, 용량은 사용자가 가끔 확인. 연락처 nonlinear14@gmail.com(공개용) |
| 6 | 확장(EPUB, 이미지 업로드 등) | 대기. "룰 팩" = 룰 파일 제작(남은 룰: 더블크로스 서플(크롤링 카오스 등) — 크툴루 펄프는 하지 않음, 2026-12-05) |

**2단계 사용자 확인 (2026-11-26)**
- ✅ **Roll20 실제 붙여넣기:** 디자인이 유지됨.
- ✅ **Roll20 '웹페이지, 전체' 저장 + 원래 주소 되살리기 (2026-11-27):** Roll20 채팅 아카이브는 메시지를 `msgdata = "<base64 JSON>"` 로 싣고 스크립트로 그린다. 'HTML만' 저장은 그려지기 전 원본이라 `div.message` 가 없어 불러올 수 없다(전용 오류 문구). 안내를 '웹페이지, 전체'로 바꾸고, `parse.ts` 의 `readArchiveImages` 가 msgdata 에서 메시지 번호별 원래 저널(`avatar`)과 본문 이미지(<img>, [글](주소), 맨 이미지 주소)를 찾아 PC 폴더 경로를 나온 차례대로 바꾼다. 실제 샘플: 저널 PC 경로 0개, 본문 이미지 11개 모두 되살림.
- ✅ **캔버스 폭 450px (2026-11-27):** 템플릿 4종 `width` 430→450. 폭은 핸드아웃에 저장되지 않고 템플릿에서 오므로 기존 핸드아웃도 함께 넓어진다(저장 값 변화 없음). 편집 화면 `.canvas-stage .hc-canvas` max-width, 목록 미리보기 `.template-preview-scale` 폭도 450.
- ✅ **휴대폰 로그 미리보기 스크롤 (2026-11-27):** 750px 이하에서 `.log-stage` 를 `max(320px, 68dvh)` 로 묶어 상자 안에서만 스크롤(PC는 원래 같은 방식). 캐릭터 바꾸기 목록(`SpeakerMenu`)은 아래로 열면 상자 밖으로 잘릴 때 위로 열고(`useOpenUpward`, 그림자 DOM의 host 기준), 양쪽 다 모자라면 넓은 쪽 높이에 맞춰 줄인다.
- ✅ **이름 직접 고치기 · 캐릭터 목록 스크롤 (2026-11-27):** `LogPreview.tsx` 의 `NameEditor`(이름 더블 클릭)와 `SpeakerMenu` 의 이름 직접 입력 칸(휴대폰). `resolveTypedSpeaker`(model.ts)가 대소문자·앞뒤 공백을 무시해 기존 캐릭터 이름으로 맞추고, 없으면 새 이름 그대로 `setMessageSpeaker`. 글자 칸 blur 는 포커스가 이름 칸·캐릭터 목록으로 갈 때 수정을 끝내지 않는다. 패널 `.char-list` 는 1050px 초과에서 max-height 자체 스크롤.
- ✅ **목록 칩 · 귓속말 항목 · 원래 색 (2026-11-27):** `DocumentList` 의 `kindColumn`(컬러칩, `lib/kindChips.ts`)·`showVisibility`. 로그 플랫폼은 목록 조회의 `format:content->>format`(ccfolia 로 시작하면 코코포리아). 로그 편집: `detectColors.ts` 가 미리보기(그림자 DOM)의 계산된 색을 읽어 색 동그라미에 보여 줌(사용자가 고른 칸은 세지 않음, 저장 안 함). 귓속말 묶음 = `kind==='whisper'` 또는 판정 중 `private`/(To·From) 머리(`isWhisperGroup`), 설정 열쇠 `__whisper__`, `effectiveSetting` 으로 캐릭터 설정보다 우선. 예전 `options.hideWhispers` 는 읽기만 하고 귓속말 항목에서 끌 때 함께 끈다.
- ✅ **기본 핸드아웃 (2026-11-27):** 운영 계정의 "핸드아웃 샘플" content 를 `src/features/handout/templates/sample.ts` 에 그대로 옮겼다. `useSeedSampleHandout` 가 아카이브·템플릿 선택창에서 목록이 비었을 때 `repo.hasEver('handout')`(지운 문서 포함)로 확인해 한 번도 없던 계정에만 만든다(같은 기기 여러 탭은 Web Locks 로 막음). 빈 선택창의 예전 4종은 샘플로 대체. 샘플을 고치려면 운영 계정에서 고친 뒤 content 를 다시 옮긴다.
- ✅ **Roll20 아웃라인 (2026-11-27):** 블록 편집 뒤 붙여넣기에서 틀·공백·2열 표에 회색 테두리와 여분 여백이 보였다(Roll20 이 표 칸에 스타일을 입힘). 틀·공백은 `<div>`, 남은 표는 테두리·여백을 `!important` 로 지우도록 `blockRoll20.ts` 수정. 사용자 Roll20 확인 완료.
- ✅ **한글·영어 입력:** 캔버스 입력에 이상 없음.
- ✅ **두 기기 충돌 처리:** PC·휴대폰 모두 안내와 두 버튼 정상 (휴대폰은 하단 고정 안내로 수정 후 재확인, 2026-11-26).

**5단계 보안 점검 때 할 일 (사용자 요청: 남은 할 일을 정리해 달라고 할 때만 요약해서 함께 보여 줄 것)**
- [x] 공유 페이지 XSS(2026-11-30): 공유 사본의 룰 틀 · CSS 를 그대로 그리던 것 → `SheetFrame` 이 늘 다시 정리. 회귀 테스트 `sheetUi.test.tsx` "공유 페이지".
- [x] RLS 점검(2026-11-30): 본인 행만 · 비로그인은 `get_shared_sheet` 한 건만. 보완은 `0005_limits.sql`(공유 수정 조건, 문서 10MB · 1,000개). `npm audit` 0건.
- [x] 가끔 실패하던 핸드아웃 템플릿 선택 창 테스트: 재현되지 않아 비동기로 바뀌는 것을 기다리게 고침.
- [x] (2026-11-30 완료 — `src/lib/publicUrl.ts`) 이미지 주소 검사(`model.ts` `validateImageUrl`)가 내부망·자기 컴퓨터 주소(`https://192.168.…`, `https://127.0.0.1/…`, `localhost` 류)를 통과시킨다. 핸드아웃을 받은 사람의 브라우저가 자기 내부망으로 요청을 보내게 될 수 있으므로 IP 주소·사설 대역·`.local` 등을 막는다. 블록 이미지(`layout.ts`)와 로그 저널 주소(`isWebUrl`)도 함께 본다.

**2단계 개선 후보 정리 (2026-11-27)**
1. ✅ 해결(2026-11-28): 문서 주소는 `DocumentPage` 의 `useEditorRoute` 가 문서를 열기 전에 종류만 읽어(대기 기록 → 사본 → 서버) 맞는 편집기로 넘긴다. 예전 `{ text }` 핸드아웃은 스튜디오가 안내 + "업데이트"(`layoutEdits.upgradeLegacy`)로 바꾸기 전까지 편집을 막는다. 상단 목록 항목에 `docType` 을 실어 핸드아웃 · 롤꾸코드는 바로 그 편집기로.
2. 삭제된 핸드아웃 복구 화면은 "새 문서로 복구"만(`DeletedRecovery` 의 `restoreOnly`). "내용 복사"는 글자만 복사돼 빼고, "변경 버리기/사본 지우기"는 이 기기의 사본을 정리하는 유일한 방법이라 남김.
3·4. 예전 칸 편집기 `EditableField.tsx` 삭제. 새 글상자 편집기(`RichField.tsx`)는 붙여넣기와 마찬가지로 바깥에서 끌어다 놓은 글도 평문으로 넣는다(칸 안에서 옮기기는 브라우저에 맡김).
5. 해결(예전 '새 문서' 창 삭제).
6. 위 '5단계 보안 점검 때 할 일'로 옮김.

**핸드아웃 블록 편집 (2026-11-26 배포)**
- 템플릿은 바깥 틀(폭·테두리·여백)과 처음 블록만 정한다. 내용은 `layout.rows`(행마다 블록 1–2개). 블록: 글상자(`text`), 이미지(`image`, 주소 없고 `rule` 이 있으면 구분선). 배경색은 `style.background`.
- 기존 핸드아웃은 `layout.ts` 의 `deriveRows` 가 템플릿 + `fields` 에서 블록을 만들어 보여 준다(id: `f-칸` · `s-순번` · `r-순번` · `m-칸` · `img`). 처음 고칠 때 `layoutEdits.ts` 가 보이던 블록을 `layout.rows` 에 적고 `fields` 는 그대로 둔다.
- 화면: `canvas/BlockCanvas.tsx`(고르기 · 손잡이 끌기 · ↑↓ 키 · 2열, 구분선은 2열 불가), 패널 `studio/DesignPanel.tsx`(배경색 → 블록 추가 → 고른 블록 편집), 내보내기 `studio/ExportPanel.tsx`(롤꾸 복사 `blockRoll20.ts`, JPG `exportImage.ts`).
- 글꼴은 Pretendard(`src/lib/pretendard.ts`). Roll20 에서는 설치된 컴퓨터에서만 Pretendard. JPG 에는 CORS 를 허용하지 않는 다른 사이트 이미지는 빠진다(빠진 수를 알림).
- 되돌리기 · 다시 실행(`src/lib/useEditHistory.ts`, 이 화면을 연 동안 100단계): 디자인 설정 맨 위 버튼과 Ctrl+Z · Ctrl+Shift+Z · Ctrl+Y(글상자 입력 중에도, 제목·HEX 입력칸은 그 칸의 되돌리기). 같은 글상자에 이어서 입력한 글 · 같은 색 고르기는 1초 안에 이어지면 한 단계로 묶는다. 블록 삭제 확인 창은 없음(되돌리기로 복구).
- 2열 줄: `split`(왼쪽 너비 %, 20–80 정수, 없으면 50). 사이 손잡이를 끌어 조절(키보드 조작 없음). 두 블록은 같은 높이(더 높은 쪽) · 내용은 세로 가운데 · 위아래 여백은 줄에 한 번(`rowMargins`).
- 구분선 편집: 선 색 · 길이(px, 10–내용 칸 너비 `contentWidth`, 없으면 `widthPercent`) · 굵기(1–10px) · 스타일(실선 · 점선 · 1점 쇄선 · 2점 쇄선, `lineSegments` 로 조각을 만들어 화면은 span, 롤꾸 복사는 표 칸). 편집 화면에서만 구분선 블록의 위아래 12px 를 고르는 영역으로 넓힌다.
- 테두리(2026-11-26): 지원하지 않는다(사용자 결정). 모든 템플릿에서 틀 테두리를 지웠고 `frame.border` 도 없앴다(조사 기록 머리칸 아래 선은 구분선 블록).
- 색 고르기(`DesignPanel.tsx` ColorField): 로그 에디터처럼 동그라미 → 창(색 고르기 · 기본 색으로). 브라우저 색 창에서 끄는 동안(input)은 적용하지 않고 고른 색이 정해질 때(change) 한 번 적용. Chrome 은 Enter 와 창 바깥 클릭 모두 change 로 확정하고, Esc 는 취소. HEX 직접 입력도 있음.
- 공백 블록(`type: 'space'`, `height` 1–200px, 새 공백 16px): 블록 사이 간격. 템플릿에서 블록을 만들 때(`deriveRows` → `withSpacers`) 블록 위아래 여백을 공백 블록으로 바꾸고(맞닿은 여백은 큰 쪽) 블록 여백은 0. 이미 `layout.rows` 가 저장된 핸드아웃은 저장된 여백을 그대로 둔다. 2열 불가, 편집 화면에서만 점선 · '공백 Npx' 표시, 롤꾸 복사는 높이만큼의 빈 표 칸.
- 세로 정렬(위 · 가운데 · 아래): 글상자 · 이미지 블록의 `valign`(없으면 가운데). 편집 옵션은 1열에도 나오지만 모양은 2열 줄에서만 보인다. 롤꾸 복사는 2열 칸의 valign.
- 템플릿 선택 창(2026-11-27, `pages/TemplatePicker.tsx`): 템플릿 아카이브의 내 핸드아웃(최근 수정순, 열 때마다 새로 불러옴), 카드는 미리보기 · 이름 · '이 템플릿 사용하기'(사본, `useCopyHandout`), 이름 검색. 아카이브가 비어 있을 때는 기본 핸드아웃 "핸드아웃 샘플"만 보여 준다(2026-11-27).
- 여러 개 고르기(2026-11-27): Ctrl(Cmd)+누르기로 같은 종류(`blockKind`: 글상자 · 이미지 · 구분선 · 공백)만 더하거나 뺀다. 다른 종류는 무시하고 지금 선택 유지. 편집 칸은 처음 고른 블록 값을 보여 주고 바꾼 값을 모두에 적용(되돌리기 한 번), 굵게 · 기울임은 하나라도 꺼져 있으면 모두 켬. 여러 개를 고르면 옮기기 손잡이는 숨김. 휴대폰(터치)에서는 쓰지 않음. 블록 손잡이 ↑ ↓ 키 · 2열 ← → 키 옮기기는 없앴다.
- 글상자 자간(`letterSpacing` px, 0.5 단위, −5–20) · 행간(`lineHeight` 배수, 0.1 단위, 0.8–3): 가로 정렬 위.
- 일부 글자 꾸밈(2026-11-27, `richText.ts` · `canvas/RichField.tsx` · `canvas/richDom.ts`): 글상자 `runs: [{t, s?}]`(블록 꾸밈과 다른 값만, 꾸밈이 없으면 runs 없음 · text 는 runs 를 이은 값). 글상자 안에서 드래그한 범위가 있으면(글상자 하나만 고른 경우) 색 · 굵게 · 기울임 · 밑줄 · 취소선 · 크기 · 자간 · 행간이 그 글자에만, 없으면(손잡이 · 커서만) 글상자 전체에 적용하고 조각의 같은 꾸밈은 지운다. 정렬은 항상 전체. 범위는 패널로 포커스가 옮겨가도 유지하고 CSS Custom Highlight(`::highlight(hb-range)`)로 칠해 둔다. 단축키 Ctrl/Cmd+B · I · U · D 는 글상자를 골랐을 때만(입력칸은 브라우저 기본). 밑줄 · 취소선은 항상 조각 span 에서 그린다(바깥 꾸밈은 안쪽에서 끌 수 없어서).
- 초기화: 되돌리기 아래 버튼 → 확인 창 → `resetToTemplate`(템플릿 기본 content 로, 제목은 그대로). 되돌리기로 복구 가능.
- 이미지 편집은 주소만 (대체 텍스트 입력 없음, 저장된 alt 는 그대로 출력에 씀).
- 글상자 정렬(왼쪽 · 가운데 · 오른쪽). 이미지는 항상 블록 너비 100%, 높이는 원본 비율(템플릿의 maxWidth 는 쓰지 않음).

**사이드바·홈 (2026-11-26 개편, 2026-11-28 기준으로 정리)**
- 상단바·사이드바(2026-11-27 개편): 상단바가 맨 위 전체 폭이고 왼쪽에 사이트 아이콘·ORarchive·부제(PC만, `TopBrand`). 주사위 아이콘이 사이드바 접기·펴기 버튼(`lib/sidebar.ts`, 2026-11-27), 이름·부제를 누르면 홈. 경로(Workspace › 화면) 표시는 없앴다. 오른쪽은 동기화 표시·계정. 사이드바는 상단바 아래, 메뉴와 '내 클라우드 공간'만. 넓은 화면은 접으면 완전히 사라지고 이 기기에 기억(`folio-sidebar-collapsed`). 1050px 이하(휴대폰 포함)는 평소 없음, 버튼으로 상단바 아래 서랍을 열고 메뉴를 고르거나 바깥·Esc 로 닫힘. 하단 메뉴는 없음. 움직임(2026-11-27): 넓은 화면은 폭 248↔0 을 0.28초(cubic-bezier(.22,.61,.36,1))로, 메뉴 글자는 폭 고정·흐려짐. 긴 로그 편집 화면(`.app:has(.log-editor)`)은 매 프레임 다시 그리지 않게 사이드바만 미끄러지고 본문 폭은 한 번에. 서랍은 닫을 때도 끝까지 미끄러진 뒤 감추고 배경은 서서히. 움직임 줄이기 설정이면 효과 없음. 접힌 사이드바는 `inert`·`aria-hidden`.
- 메뉴(2026-11-28 순서): 캐릭터 아카이브(`/characters`) → 로그 아카이브(로그 목록 `/logs` · Roll20 로그 편집 `/studio/log/roll20` · 코코포리아 로그 편집 `/studio/log/ccfolia`) → 템플릿 아카이브(템플릿 목록 `/templates` · 핸드아웃 편집 `/studio/handout` · 롤꾸코드 편집 `/studio/roll20code`) → 설정(계정 설정, 그 아래 "화면 전환" 스위치). 예전 주소 `/templates/roll20` → 템플릿 목록, `/studio/log` → 로그 목록. 상위 메뉴는 아이콘, 하위 메뉴는 아이콘 없이 들여쓰기.
- 대시보드·내 프로젝트·내 보관함(`/library`)과 '새 문서' 창은 삭제했습니다. 1단계에서 만든 로그·캐릭터 문서는 로그 에디터·캐릭터 아카이브를 만들 때 그쪽 목록에 보여 줍니다(데이터는 그대로 있음).
- 템플릿 아카이브 › 템플릿 목록(2026-11-28): 핸드아웃 · 롤꾸코드를 함께 보여 줌(미리보기/목록 토글, 이름 검색, 전체/핸드아웃/롤꾸코드 선택, 삭제). 고르면 미리보기 창 없이 바로 원본 편집기. "새 핸드아웃"은 선택 창 없이 "새 핸드아웃" 양식 편집기(`/studio/handout/new`, 저장할 때 목록에 생김), "새 롤꾸코드"는 빈 롤꾸코드 편집기. 핸드아웃 편집 메뉴는 템플릿 선택 창(내 핸드아웃 목록 — 고르면 사본으로 편집기, 안의 "새 핸드아웃"도 같은 새 편집기). 핸드아웃 샘플은 처음 한 번 자동으로 넣는다.
- 홈(`/`, 2026-11-28): 캐릭터 아카이브(빈 상태) → 로그 아카이브(최근 수정 4건 + Roll20 로그 편집 · 코코포리아 로그 편집 버튼) → 템플릿 아카이브(최근 연 4개 + 핸드아웃 편집 · 롤꾸코드 편집 버튼).
- 브랜드(2026-11-26): 사이드바 'ORarchive / ORPG를 위한 툴 아카이브', 사이트 아이콘은 금색 눈 5 주사위를 시계 방향 45도로 돌린 직접 그린 SVG(`Brand.tsx`, `public/favicon.svg`, 2026-11-27). 브라우저 탭 제목도 '· ORarchive'. 사이드바 아래 계정 칸은 삭제하고 '내 클라우드 공간' 칸이 그 자리. 서비스 이름은 ORarchive로 확정, 화면의 FOLIO 표기는 모두 바꿨다(내부 저장소 키 `folio-*`·`FolioClient` 는 유지). 최근 조회 기록은 기기별 localStorage(`src/lib/recentViews.ts`). 캐릭터·Roll20 코드 화면을 만들 때 `recordRecentView`를 호출해야 홈에 나옵니다.
- 다크 모드: `src/lib/theme.ts` + `src/styles/theme-dark.css`(토큰 값만). 처음엔 기기 설정을 따르고 바꾸면 기억(`folio-theme`). 색은 5-3 "UI 개편" 참고 — 화면 코드는 토큰만 쓰므로 다크 덮어쓰기를 따로 만들지 않는다.

## 2. 주요 주소와 계정
| 항목 | 주소 | 비고 |
|---|---|---|
| 사이트 | https://nonlinear14.github.io/ORarchive/ | `main`에 push하면 자동 배포 |
| 저장소 | https://github.com/Nonlinear14/ORarchive | 공개 저장소. 배포 계정은 Nonlinear14 |
| Supabase | https://supabase.com/dashboard/project/uankwfwwhdirrklqacqe | 로그인, DB(서울 리전) |
| Google OAuth | Google Cloud Console의 `folio` 프로젝트 | 앱 이름 ORarchive. **테스트 모드**라 테스트 사용자만 로그인 가능 |
| 목업 | `mockup/trpg_folio_mockup_v3.html` | 디자인 기준 |

**비밀 값은 이 문서와 저장소에 넣지 않습니다.** 대상은 Supabase service_role·secret 키, DB 비밀번호, Google Client Secret입니다. 이 값들이 필요하면 각 서비스의 팀 초대로 직접 접근하세요.

## 3. 넘겨주는 사람이 할 일
1. **GitHub:** 따로 할 일이 없습니다. 저장소 소유 계정(Nonlinear14)은 새 작업자 본인의 계정입니다.
2. **Supabase:** 새 작업자가 Supabase 프로젝트에 들어갈 수 있는지 확인합니다.
   - Supabase를 Nonlinear14의 GitHub 계정으로 가입했다면 새 작업자도 같은 방식으로 로그인할 수 있습니다.
   - 다른 계정으로 만들었다면 Organization 설정 → Team → **Invite**에서 새 작업자를 Developer 이상으로 초대합니다.
3. **Google Cloud:**
   - `folio` 프로젝트의 **Google 인증 플랫폼 → 대상 → 테스트 사용자**에 새 작업자의 Google 계정을 추가합니다.
   - OAuth 설정까지 맡길 경우 **IAM → 액세스 권한 부여**로 편집자 권한도 줍니다.
4. **이 문서와 `CLAUDE.md`가 포함된 커밋이 `main`에 push되었는지** 확인합니다.
5. 넘겨준 뒤에는 이 PC에서 Nonlinear14 로그인을 해제해도 됩니다(`gh auth logout`, Windows 자격 증명 관리자의 github.com 항목 삭제).

## 4. 받는 사람이 할 일 (새 PC)
1. **설치**
   - Git
   - Node.js 24 (22.22 이상)
   - Python 3: 브라우저 확인 스크립트를 쓸 때만 필요. `pip install playwright`
   - Google Chrome
2. **계정 준비**
   - GitHub는 본인 계정(Nonlinear14)으로 로그인합니다.
   - Supabase와 Google Cloud는 받은 초대를 수락하거나 기존 계정으로 로그인합니다.
3. **코드 받기와 실행**
   ```bash
   git clone https://github.com/Nonlinear14/ORarchive.git
   cd ORarchive
   cp .env.example .env
   npm install
   npm test -- --run
   npm run dev
   ```
   - `.env`에는 Supabase **Project URL**과 **publishable 키**를 넣습니다. Supabase 대시보드의 Project Settings → API Keys에서 확인할 수 있습니다.
   - 개발 서버 주소는 http://localhost:5173/ORarchive/ 입니다.
4. **Claude 데스크톱 앱에서 이어서 작업하기**
   1. Claude 데스크톱 앱의 **Code** 탭을 열고, 작업 폴더를 방금 받은 `ORarchive` 폴더로 지정합니다.
   2. 첫 메시지로 이렇게 입력합니다: **"`docs/HANDOFF.md`와 `CLAUDE.md`를 읽고 현재 상태를 요약한 뒤, 다음 작업을 제안해 주세요."**
   3. `CLAUDE.md`는 Claude가 자동으로 읽습니다. 이전 PC에서 쌓인 Claude 메모리는 옮겨지지 않지만, 필요한 결정 사항은 모두 `CLAUDE.md`와 이 문서에 담겨 있습니다.

## 5. 진행 중: 3단계 로그 에디터 (Roll20 먼저)
**샘플:** 사용자 PC의 `올카이브 제작` 폴더에 Roll20 채팅 아카이브 저장본 3개(`Chat Log for …html`)와 레퍼런스 1 스크린샷이 있습니다. 다른 사람의 대화가 들어 있으므로 저장소에 올리지 않습니다.

**샘플 분석 요약**
- 대화는 `#textchat > .content` 안의 `div.message`들. 종류: `general`, `general you`(저장한 사람), `desc`, `private whisper`, `rollresult`(/r), `hidden-message`, 이미지 메시지, 인라인 주사위(`inlinerollresult` + `fullcrit/fullfail`), 시트 롤템플릿(`sheet-rolltemplate-*`), 직접 꾸민 `<a style>`(롤꾸).
- 같은 사람이 이어 말하면 `spacer/avatar/tstamp/by`가 빠진다 → 앞 메시지의 화자를 이어받는다.
- 저장 파일 안의 `<style>` 하나에 캠페인 시트의 롤템플릿 CSS가 들어 있다 → 자동 추출해 미리보기·내보내기에 쓴다. 붙여넣기에는 없다.
- '웹페이지, 전체'로 저장하면 이미지 경로가 `./…_files/…`(PC 폴더)로 바뀐다 → 'HTML만' 저장 권장, 깨진 저널은 캐릭터 설정에서 주소 입력.
- 가장 큰 샘플(메시지 약 4,200개)의 대화 부분은 약 1.2MB.

**확정된 범위 (2026-11-26)**
- 로그 아카이브 › 로그 목록(`/logs`): 내 로그 목록 + 오른쪽 위 '새 로그 불러오기'. Roll20 로그 편집 메뉴는 핸드아웃 편집처럼 등록 창을 바로 띄운다(닫으면 이전 화면, 바로 들어왔으면 로그 목록). 불러오기 창에서 HTML 파일 올리기 또는 채팅 아카이브 페이지 붙여넣기(Ctrl+A → Ctrl+C → Ctrl+V, 레퍼런스 4 방식).
- 편집 화면은 템플릿 에디터와 같은 틀: 가운데 Roll20 모양 로그(메시지 클릭 수정, 복제·이동·삭제·아래에 추가, 되돌리기), 오른쪽 설정(캐릭터·일괄 정리·찾아 바꾸기·표시·내보내기).
- 내보내기: 'HTML 파일 저장'과 '블로그용 코드 복사'를 각각 버튼으로.
- 원본은 서버에 저장하지 않는다(사용자 기기에 파일이 있음). 편집본만 저장.
- 시트 판정·주사위(인라인 판정 포함)는 내용 수정 불가(삭제·이동·숨기기만). 꾸민 글자(롤꾸: style 이 붙은 `<a>`·`<span>`)는 html 그대로 두고 글자만 고친다(`styledText.ts`, `setMessageHtml`). 수정 칸에서 인라인 판정·이미지는 contenteditable=false 로 잠그고, 찾아 바꾸기도 꾸민 글자의 글자 조각만 바꾼다.
- 저널: 원래 Roll20 주소가 있으면 사용, PC 경로면 캐릭터 설정에서 주소 입력 안내.
- 진행: 화면 목업 확인 → 구현 → 2026-11-26 배포. 목업: Claude 아티팩트 "Roll20 로그 에디터 화면 목업".

**구현 메모 (Roll20)**
- 코드: `src/features/log/roll20/` — `parse.ts`(읽기·DOMPurify 정리·룰 감지), `model.ts`(저장 형식·검사), `edits.ts`(고친 경로만 바꾸는 편집 연산), `render.ts`(Roll20 모양 HTML·채팅 CSS), `export.ts`(HTML 파일·블로그용 인라인 코드), `editor/`(편집 화면·미리보기·패널), `pages/`(목록·불러오기 창).
- 미리보기는 그림자 DOM 에 그린다 (불러온 시트 CSS 가 앱을 바꾸지 못하게). 화면 테스트는 `host.shadowRoot` 안을 찾는다.
- 목록의 룰은 `content->>rule` 만 조회한다 (`SUMMARY_COLUMNS`).
- 화면 문구에서 Roll20 의 avatar 는 **"저널"**이라고 부른다 (사용자 지시). 코드 이름은 avatar 그대로.
- 확장 프로그램 꾸밈(`extensionCss.ts`, content.extCss): 파일은 확장 프로그램 <style>(data-source 등)에서 메시지·판정 표 규칙만, 붙여넣기는 크롬이 넣은 style 속성을 메시지 종류별 규칙으로. 글꼴·Roll20 화면 규칙 제외. 토글 없음(감지되면 그대로 반영).
- CSS 순서(`logCss`): Roll20 기본 → 시트(title=charsheet) → 확장 꾸밈 → 표시 설정. 캐릭터 색은 !important.
- desc 서술은 characters['__desc__'] (배경·대사 색만). 이름이 GM 인 화자는 일반 캐릭터.
- 메시지는 그 자리에서 수정(contentEditable, `editor/inlineText.ts`), 수정 중 이름·저널 클릭으로 화자 바꾸기.
- 로그 속 이미지(저널 제외)를 누르면 이미지 바꾸기 창(`editor/ImageDialog.tsx`): 파일은 긴 쪽 800px 이하로 줄여 로그 안에 data URL 로 저장, 또는 https 링크. `setMessageImage` 는 그 이미지의 src 만 바꾼다.
- desc 서술 기울이기 토글(characters['__desc__'].italic=false). 끄는 규칙은 확장 꾸밈보다 앞에 두어 확장 프로그램 설정이 우선.
- 미리보기에만 Pretendard 웹폰트(`editor/viewerFonts.ts`). 내보내기에는 넣지 않는다. 글꼴 메뉴는 만들지 않기로 함.
- 실제 샘플 확인: `src/features/log/roll20/samples.local.test.ts`(저장소 제외, `*.local.test.ts`)를 만들어 `SAMPLE_DIR` 의 저장본을 읽어 볼 수 있다.

## 5-0. 코코포리아 로그 편집 (2026-11-29 배포)
- 코드: `src/features/log/ccfolia/` — `parse.ts`(HTML: `<p><span>[탭]</span><span>이름</span> : <span>글</span></p>`, 글은 textContent 만 · `<br>`→줄바꿈 / JSON: `messages[{name,color,text,type,channelName,extend.roll.result,iconImage}]` + `images{해시: data URL}`, `parseCcfoliaFile` 이 고름), `classify.ts`(그릴 때 글을 보고 system · 주사위 · 표 · 대사로 나눔 — 저장하지 않음), `model.ts`(format `ccfolia-log`: messages · characters · tabs · narrators · options), `render.ts`(S-3 · D-3 · T-2 카드, 색 우선순위 탭 > 캐릭터 > 원래 색), `edits.ts`(탭 · 서술자 · 아래에 추가 · 화자 바꾸기 · 찾아 바꾸기 — 나머지는 `roll20/edits.ts` 를 그대로 씀), `avatars.ts`(JSON 프로필 이미지 → 96×96 저널), `export.ts`, `editor/`, `pages/`.
- Roll20 패널 · 미리보기의 부품(`ColorRound`(set 으로 탭 색) · `AvatarDialog` · `Toggle` · `Section` · `NameEditor` · `SpeakerNames` · `OVERLAY_CSS` · `useOpenUpward.ts`)을 함께 쓴다.
- 경로: `documentPath(type, id, format)` — 목록은 `format` 으로 바로, `/documents/:id` 와 Roll20 로그 주소는 내용을 보고 넘긴다.
- 실제 샘플(HTML 3개 · JSON 1개)은 다른 사람의 대화라 저장소에 넣지 않는다. 확인용 `*.local.test.ts`(저장소 제외)로 읽어 봄: JSON 과 같은 세션의 HTML 이 1840개 메시지 모두 같게 읽힌다.
- 목업: Claude 아티팩트 "코코포리아 로그 편집 — 실제 화면 목업"(지어낸 데이터).

## 5-9. 4단계 캐릭터 시트 — 4-5 나머지 룰 (진행 중)
- 인세인 구판 룰 파일(버전 1) 완료, 2026-11-30. 결정 내용은 CLAUDE.md 캐릭터 시트 줄의 "4-5". 룰 파일은 저장소 밖(운영자 작업 폴더의 생성 스크립트)에서 만든다.
- 이 단계의 사이트 변경: `formula.ts` INLIST, `ccfolia.ts` 명령 줄의 넣은 값 줄바꿈 → 띄어쓰기, `SheetFrame.tsx` isEmptyBox 가 select 값도 봄. 테스트 룰에 `side` 드롭다운(data-hide-empty) 추가.
- 인세인 구판 버전 2(SCP 체크 포함, 2026-11-30): 레퍼런스는 TRCarrot 엑셀(재배포 금지 — 칸 구성만 참고). 사이트 변경: `ccfolia.ts` status · params `if`, `sheetSpec.ts` growthBase + `useGrowthTargets.ts` baseOf(성장 반영 시작값 = 보이는 계산값).
- 마기카로기아 룰 파일 버전 2 완료, 2026-11-30. 사이트 변경: `ccfolia.ts` commands 의 `lines`(장서 줄 + 주구 영창 짝짓기), 틀 약속 `data-max`(`sheetSpec.ts` RepeatSpec.max · `SheetFrame.tsx` 줄 추가 버튼 숨김 — 앵커 최대 10개).
- 더블크로스 3rd 룰 파일(버전 1) 완료, 2026-11-30. 사이트 변경: `formula.ts` PICK · NUM, `ccfolia.ts` nameSuffix, `SheetFrame.tsx` data-grow.
- 4-5 는 여기서 마침(사용자, 2026-11-30): 시노비가미 · 스트라토 샤우트 · 인세인 대형판 · 크툴루 펄프와 각 서플 체크는 나중에. 다음은 5단계(공개 베타).
- 인세인 대형판 룰 파일(버전 1) 완료, 2026-12-06: 목업 3차례 뒤 확정, 결정 내용은 CLAUDE.md 캐릭터 시트 줄. 사이트 변경: `ccfolia.ts` status `each`(특수 상태치를 줄마다 status 로). 생성 스크립트는 구판처럼 저장소 밖, 암호는 claude.ai 프로젝트 문서 `claude/rule-files.md`.
- 시노비가미 룰 파일(버전 1) 완료, 2026-12-06: 레퍼런스 '시노비가미_2'(자동화 시트) + '시노비가미 (1)', 목업 2차례 뒤 확정. 사이트 변경 없음. 결정 내용은 CLAUDE.md 캐릭터 시트 줄.
- 스트라토 샤우트 룰 파일(버전 1) 완료, 2026-12-06: 레퍼런스 '스트라토샤우트 (1)' · '_2' · '_3', 목업 2차례 뒤 확정. 사이트 변경 없음.
- 2026-12-06 정리: 레퍼런스 원본(엑셀 · PDF · 채팅 로그 등 업로드 사본), 분석 덤프, 룰 생성 스크립트 · 원본 폴더, 목업 캡처, 레퍼런스가 담긴 아티팩트 3개(룰 파일 목업 · Roll20 로그 에디터 화면 목업 · 코코포리아 로그 디자인 시안)를 지움. 룰 수정은 사용자가 주는 ZIP + 암호로만(CLAUDE.md 캐릭터 시트 줄). 사용자 PC `올카이브 제작` 폴더와 claude.ai 프로젝트 문서 "룰 파일 · 암호 목록"은 남김.
- (보관) 남은 레퍼런스: 인세인 대형판(레퍼런스: 엑셀 `인세인 대형판` · 두 번째 엑셀의 `인세인` 시트), 마기카로기아 · 시노비가미 · 더블크로스 · 스트라토 샤우트.

## 5-8. 4단계 캐릭터 시트 — 4-4 공유 (2026-11-30 배포)
- DB: `supabase/migrations/0004_shared_sheets.sql`(사용자가 SQL Editor 에서 실행함, 2026-11-30). 타입은 `database.types.ts` 의 `shared_sheets` · `get_shared_sheet`.
- 코드: `sheet/shareStore.ts`(SharePayload · createShareRepository · fetchShared · shareUrl · useShares), `sheet/ShareDialog.tsx`, `sheet/pages/SharedSheetPage.tsx`(`/share/:id`, App.tsx 에서 AppShell 밖), `editor/SheetTab.tsx`(공유하기 버튼 · 사본 만들기), `editor/CharacterEditorPage.tsx`(저장 뒤 unshareRemoved — 지운 버전 · 시트의 공유 해제).
- 테스트: `sheetUi.test.tsx` 의 "공유 (4-4)". 가짜 Supabase 는 `shared_sheets` 표와 `get_shared_sheet` rpc 를 흉내 낸다(fetchShared 는 uuid 모양 id 만 받으므로 테스트 id 도 uuid 모양).
- 다음 4-5: 나머지 룰(마기카로기아 등) 룰 파일.

## 5-7. 4단계 캐릭터 시트 — 4-3 버전 · 시트 지우기 · 코코포리아 복사 · 성장 반영 (2026-11-30 배포)
- DB 변경 없음. 결정 내용은 CLAUDE.md 캐릭터 시트 줄의 "4-3".
- 코드: `character/model.ts`(copyVersion · renameVersion · removeVersion · setCurrentVersion · removeSheet · DELETE_SHEET_TEXT · applyGrowth, ScenarioRecord.sheetGrowth · applied, resolveScenario 는 모르는 키 보존), `editor/SheetTab.tsx`(한 줄 막대 · 룰 파일 불러오기 useRuleFull · 복사), `editor/useGrowthTargets.ts`(시트마다 반영할 칸), `editor/ScenarioTab.tsx`(EditRow 아래 "시트에 반영" 줄), `sheet/ccfolia.ts`(copy 읽기 · 검사 · buildCcfolia), `sheetSpec.ts`(data-label · growthTargets · specScope · checkExpression, computeSheet 결과에 evaluate · rowCount).
- 테스트: `ccfolia.test.ts`, `sheetUi.test.tsx`(버전 · 시트 지우기 · 복사 · 성장 반영).
- 크툴루 룰 파일은 저장소 밖 `gen_coc7.py` 로 만든다(버전 6). 원본은 사용자에게 "크툴루의 부름 7판 원본(버전 n).zip" 으로 전달.
- 4-4 공유는 5-8.

## 5-6. 4단계 캐릭터 시트 — 4-2 시트 엔진 · 룰 파일 (2026-11-30 배포)
- DB: `supabase/migrations/0003_rule_files.sql`(사용자가 SQL Editor 에서 실행함, 2026-11-30). 타입은 `database.types.ts` 의 `rule_files`.
- 코드: `src/features/sheet/` — `formula.ts`(계산식), `sheetSpec.ts`(틀 약속 · 분석 analyzeTemplate · 검사 validateSpec · 계산 computeSheet), `sanitize.ts`(틀 · CSS 정리), `ruleFile.ts`(ZIP 읽기 readRulePackage · buildRulePackage, zip.js 는 등록할 때만 불러옴), `ruleStore.ts`(rule_files 접근 + 화면 사이 공유 목록 `useRuleFiles`, 사용자마다 따로, `toneFor`), `SheetFrame.tsx`(Shadow DOM 그리기 · 칸 채우기 fillSheet · 입력), `RuleRegisterDialog.tsx`, `ToneSwatches.tsx`, `pages/RulesPage.tsx`, `sheet.css`. 캐릭터 쪽은 `character/editor/SheetTab.tsx`, `model.ts` 의 sheets(addSheet · setSheetValues · currentVersion · sheetColors, 저장은 mergeSheets — 예전 항목 · 모르는 키 보존).
- 운영자 도구 `scripts/rule-pack.mjs`(Vite ssrLoadModule + jsdom 으로 사이트와 같은 검사). 크툴루 7판 원본은 저장소 밖(사용자에게 ZIP 으로 전달).
- 테스트: `formula.test.ts`, `sheetSpec.test.ts`, `ruleFile.test.ts`(암호 ZIP), `sheetUi.test.tsx`(시트 탭 · 내 룰 · 등록). jsdom 은 `.css?raw` 를 비워 주므로 테스트 CSS 는 직접 적는다.
- 알아 둘 점: DOMPurify 의 `ALLOWED_URI_REGEXP` 를 좁히면 모든 속성 값(type 등)에 적용돼 지워진다 — 그림 주소는 `uponSanitizeAttribute` 훅에서 data URI 로 바꾸는 방식으로만 막는다.
- 4-3 에서 버전 · 시트 지우기 · 코코포리아 복사 · 성장 반영을 끝냄(5-7).

## 5-5. 4단계 캐릭터 시트 — 4-1 (2026-11-29 배포)
- 코드: `src/features/character/` — `model.ts`(형식 · 보기 resolveCharacter · 저장 characterContent(모르는 키 · 예전 text 보존) · 칸 옮기기 moveField · 팔레트 · 시나리오 정렬 · summary), `CharacterCard.tsx`(카드 · 저널 · 룰 칩), `pages/CharacterArchivePage.tsx`, `editor/`(CharacterEditorPage · ProfileTab · ScenarioTab), `character.css`(클래스는 `cp-` · `char-` 접두 — 설정 화면 `.profile-row`, 로그 `.char-list` 와 겹치지 않게).
- 목록 조회에 `summary:content->summary` 추가(`documents.ts`), 테스트용 가짜 Supabase 도 `->` 를 읽는다. `documentPath('character')` = `/characters/:id`, 문서 주소 · 대기 목록도 캐릭터 편집기로(수동 저장이라 기본 편집기로 열지 않음).
- `useManualSave` 에 `noun`(나가기 창 문구), `avatarImage.ts` 에 `imageFileToSquares`(여러 크기 정사각형).
- 보기 / 편집(2026-11-29): `CharacterEditorPage` 의 `editing` 상태(새 캐릭터는 늘 편집), 보기는 `editor/ProfileView.tsx`, 시나리오는 `ScenarioTab` 의 `readOnly`. 이름은 칸 배치 밖(`OUTSIDE_ROWS`), 한마디는 `SOLO_FIELDS`(한 줄 혼자). 룰 칩 색은 `ruleTone`(model.ts) + `--chip-r1~8` 토큰.
- 인적사항 `항목명 | 내용`(2026-11-29): `editor/profileLayout.ts` — `useLabelWidth`(칸마다 data-group="칸 수" — 칸 수가 같은 줄의 모든 칸이 한 무리, 무리별 최대 항목명 폭을 --label-w 로, 숨은 `.cp-lab-measure` 는 CSS `content: attr(data-label)` 로 잰다), `accentStyle`(model.ts `profileAccent` · `readableOn` 대비 보정, 라이트 · 다크 값을 CSS 가 고름).
- 4-2 준비 메모(4-2 에서 룰 파일 저장은 끝남, 공유 링크는 4-4 에서 마이그레이션): 레퍼런스 분석(엑셀 · 마기카로기아 코코포리아 출력)은 이 대화의 검토 보고에 있음 — 마기카로기아는 캐릭터 말 · 장서 말 두 출력, 채팅 팔레트는 시트의 체크 칸으로 고름.

## 5-4. 2026-11-29 변경 (모두 배포)
- **로그 메시지 선택 · 옮기기 (Roll20 · 코코포리아 공통, PC):** `log/roll20/editor/messageSelect.ts` — `useMessageDrag`(고른 메시지 끌기, 놓을 자리 가로선, 상자 끝 자동 스크롤, 끈 뒤 click 버림), `useSelectionKeys`(↑↓ · Enter · Delete/Backspace · Esc, 로그 안이나 body 에서만), `useClearOnOutside`, `revealSelected`(옮긴 뒤 DOM 이 옮겨져 빠진 포커스를 되돌림). 선택은 편집기 페이지의 `selectedId`(메시지 id). 휴대폰(`touchMenu`)은 예전 메뉴.
- **핸드아웃 블록:** 손잡이(`hb-bubble`) 없앰. `BlockCanvas` 가 글상자 글자 편집 상태(`textEdit`, 고른 블록 하나일 때만)를 들고, `RichField` 는 `active` 일 때만 contentEditable(더블 클릭 자리 커서 `caretAt`, Esc 는 `stopPropagation` 후 편집만 끝). 휴대폰 두 번 톡은 pointerup 시간으로 직접 판단. 고른 블록 하나는 끌기 · ↑↓(`moveBlock` before/after), 여러 개 고르면 못 옮김(회귀 테스트 있음).
- **롤꾸코드 메시지:** 고른 표시를 블록과 같게(`ChatPreview` PICK_CSS). 끌기 · ↑↓ 로 순서 바꾸기 — `parse.ts` 의 `moveMessage`(메시지 글자 · 사이 빈 줄은 그대로, 순서만). 메시지 속 링크를 브라우저가 끌어 가지 않게 mousedown 에서 preventDefault.
- **불러오기 창:** Roll20 은 탭 없이 HTML 파일(왼쪽) · 붙여넣기(오른쪽). 로그 목록의 "새 로그 불러오기"는 `log/pages/NewLogDialog.tsx`(Roll20 / 코코포리아 탭, 한쪽을 읽으면 다른 탭 막음). 내용은 `Roll20ImportBody` · `CcfoliaImportBody`(사이드바 메뉴 창과 같이 씀). 룰 인식 · 룰 칸 없앰(예전 `rule` 값은 `resolveLog` 가 읽기만).
- **저널:** `avatarImage.ts` 의 `avatarRect` — 비율과 상관없이 높이 맞춤으로 96×96 저장. 링크 저널은 표시에서 높이 맞춤(`.av-fit`, 코코포리아 `.ccf-av`, Roll20 은 `.avatar.user-avatar` 만). 코코포리아 JSON 프로필 이미지를 줄이지 못하면 그 캐릭터만 저널 없이 넣고 편집 화면에서 알림(`location.state.avatarFailed`).
- **코코포리아 수정:** 탭 이름은 메시지 오른쪽 · 누르면 기존 탭으로 바꾸기, 대사 기본색 #1a1a1a · 이름 아래 대사, 서술자 5줄 · 탭 4개 넘으면 목록 안 스크롤, 빈 색 동그라미는 출력 색.
- **iPad 템플릿 목록:** 카드 버튼(`.handout-card-open`)을 `display:block` 으로 — WebKit 이 inline-block 버튼 속 잘린 롤꾸 미리보기 높이까지 줄 높이에 넣던 문제. 확인용으로 이 작업 환경에 Playwright WebKit 을 설치함.
- **템플릿 초기화:** 핸드아웃 · 롤꾸코드 모두 마지막으로 저장한 상태로(새 문서는 처음 연 양식). `SavingProps` 에 `reset` · `baseline` · `canReset` — 저장된 문서는 `discardChanges()` 뒤 지금 제목을 다시 `edit`, 새 문서는 처음 draft(`useState`)로. 초기화 전 `useEditHistory.record(baseline)` 로 되돌리기 기록에 남김. 예전 `resetToTemplate`(템플릿 기본 모양으로)은 없앰.
- **목록 아이콘 색:** `DocumentList` 에 `kindColumn` 이 있으면 이름 옆 `.item-square` 에 칩과 같은 `tone-green`/`tone-brown` 을 붙임(색은 `--chip-blue-*`/`--chip-green-*`). 칩이 없는 목록은 예전 무채색.
- **목록 쪽 나누기:** `lib/pagination.ts`(`PAGE_SIZE` 12 · `pageItems` 번호 규칙) · `lib/usePage.ts`(주소 `?page=` 읽고 범위 밖이면 가까운 쪽, replace 로 바꿈) · `components/Pagination.tsx`. 로그 목록 · 템플릿 목록에서 검색 · 선택을 바꿀 때 `setPage(1)`.
- **코드 정렬 설정:** `.prettierrc`(작은따옴표 · 세미콜론 없음 · 150자 · 끝 쉼표). 기존 파일을 한꺼번에 다시 정렬하지는 않았다 — 고친 부분만 맞춘다.

**계정 설정 개편 (2026-12-05, 마이그레이션 0006 실행 완료)**
- 내 클라우드 공간 50MB(`storage_usage` · `track_storage` 트리거 · `my_storage_usage(detail)` · `empty_my_trash()`), 저장이 막히면 `QuotaDialog`(AppShell), 사이드바 사용량.
- 그동안 휴지통 화면이 없어 지운 문서가 서버에 계속 남았다 → 공간 카드의 "휴지통 비우기"로 영구 삭제. 문서 1,000개 제한도 휴지통을 세므로 함께 풀린다.
- 화면 색은 `profiles.prefs.colors`(계정), 시작 때 `folio-colors`(이 기기)로 먼저 칠한다.

**비공개 운영 — 이용 암호 (2026-12-05, 마이그레이션 0007)**
- 사이트 먼저 배포(0007 전에는 암호를 묻지 않음) → 사용자가 0007 + 암호 설정 한 줄을 SQL Editor 에서 실행하면 켜짐.
- 코드: `src/lib/access.ts`(확인 · 통과 · 이 탭 기억 · 5번 틀리면 30초), `components/AccessGate.tsx`(카드), `LoginPage`(로그인 앞), `RequireAuth`(통과하지 않은 계정 · 프로필을 읽기 전에는 기다림). 이용 암호는 저장소 · 문서에 적지 않는다.

**캐릭터 시트 새로 만들기 잠금 (2026-12-07, 마이그레이션 0008)**
- 관리자가 아닌 계정은 새 룰의 시트 만들기(룰 추가) · 버전 복사(사본) · 시나리오 기록의 "시트에 반영"(새 버전)을 못 한다. 이미 있는 시트의 수정 · 버전 이름 · 버전 지우기 · 시트 지우기 · 공유 · 코코포 복사, 새 캐릭터 · 시나리오 기록 추가, 룰 파일 등록은 그대로.
- 사이트 먼저 배포(0008 전에는 막지 않음) → 사용자가 0008 + 관리자 표시 한 줄(`update public.profiles set is_admin = true where id = '계정 id';`)을 SQL Editor 에서 실행하면 켜짐.
- 잠금 풀기 · 다시 잠그기: `update public.app_settings set sheet_creation_locked = false;`(풀기) / `true`(잠그기) — 배포 없이 바뀜(열려 있던 화면은 새로고침 뒤).
- 코드: `src/features/sheet/sheetPolicy.ts`(`my_sheet_policy()` → `{ locked, admin }`, 같은 계정이면 한 번만 읽음, 읽는 중 · 실패면 막아 둠, 함수가 없으면 막지 않음), `SheetTab` 의 `canCreate`, `CharacterEditorPage` 가 `onApply` 를 넘기지 않아 "시트에 반영"이 숨음. 화면에서만 막는다(시트는 캐릭터 문서 JSON 안). 테스트 `sheetUi.test.tsx` "새로 만들기 잠금".

**캐릭터 시트 닫기 (2026-12-11, 마이그레이션 0009 — 0008 다음에 실행)**
- 결정 내용은 CLAUDE.md 캐릭터 시트 줄 "시트 닫기". 0008 스위치(`app_settings.sheet_creation_locked`)를 그대로 쓴다 — 풀면 시트 · 룰 관리는 돌아오지만 공유는 돌아오지 않음.
- 서버: `sheets_closed()`(잠금 + 관리자 아님), `documents_sheet_closure` 트리거(새 시트 · 버전 id → `ORS01`), 룰 파일 restrictive insert · update 정책, 공유 사본 삭제 + 정책 제거 + `get_shared_sheet` null. 트리거는 PGlite 로 22가지 경우를 확인함(저장소 밖 스크립트).
- 화면: `CharacterEditorPage`(시트 탭 숨김 — 저장된 내용에 시트가 있으면 남김), `SheetTab`(공유 제거 · 룰 파일 없으면 다시 등록 안내 없음), `Sidebar`(`sheetsOnly` 메뉴), `App`(`SheetsOpenOnly`), `RuleFilesCard`(계정 설정), `documents.ts`/`ruleStore.ts` 오류 문구.
- 목업: Claude 아티팩트 "캐릭터 시트 닫기 — 실제 화면 목업"(지어낸 데이터, 브랜치 `sheet-closure`).

**인적사항 개선 (2026-12-11, 마이그레이션 0010 — 사이트 배포 뒤 실행)**
- 결정 내용은 CLAUDE.md 캐릭터 시트 줄 "인적사항 개선". 0010 전에는 공유하기 버튼을 눌러도 표가 없어 오류(다른 기능은 그대로).
- 코드: `model.ts`(link · faces · `PALETTE_ROLES` · `profileAccent` · `linkHref`), `editor/ProfileTab.tsx`(`FacesEditor` · `LinkInput` · 색 자리 안내), `editor/ProfileView.tsx`(`LinkView` · `FacesView`), `editor/profileLayout.ts`(`accentStyle` 를 `.cp-layout` 에 · `nameStyle`), `profileShare.ts` · `editor/ProfileShareDialog.tsx` · `pages/SharedProfilePage.tsx`. 테스트 `profileUpgrade.test.tsx`. 0010 SQL 은 PGlite 로 12가지 경우 확인(저장소 밖 스크립트).
- 목업: Claude 아티팩트 "인적사항 개선 — 실제 화면 목업"(지어낸 데이터, 브랜치 `profile-upgrade`).

**룰 파일 암호 (사용자 요청, 2026-12-05)**
- 룰 파일 · 암호 목록은 claude.ai 프로젝트 "ORarchive" 문서 `claude/rule-files.md` 에 있다(공개 저장소에는 적지 않음). 사용자가 물어보면 그 목록을 알려 주고, 룰 파일을 새로 만들거나 암호 · 버전을 바꾸면 그 문서도 고친다.

**다음 할 일 보고 때 함께 알릴 것 (사용자 요청)**
- 주요 화면의 Safari(WebKit) 점검: 사용자가 확인, 정상 작동(2026-11-30).
- 롤꾸코드 스타일 프리셋은 취소 — 할 일 목록에서 뺀다.

## 5-1. 롤꾸코드 편집 (2026-11-28 배포)
- 새 문서 종류 `roll20code` (content: `{format:'roll20-code', v:1, code}`), 마이그레이션 `0002_roll20code.sql` 적용 완료(실제 저장·삭제로 확인).
- 코드: `src/features/roll20code/` — `parse.ts`(링크 `[글자](#" style="…")` 읽기 · 괄호 짝 맞추기 · 같은 색 묶기 · 그 자리만 고치기 · 채팅 모양 그리기), `model.ts`(문서 형식 · 새 롤꾸코드 경로), `testSamples.ts`(테스트용 샘플 3종 — 앱에는 기본 제공 롤꾸 없음), `editor/`(미리보기 + 꾸미기 카드 + 편집 패널), `pages/Roll20CodeStartPage.tsx`(선택 창: 내 롤꾸코드만 + 새 롤꾸코드). 새 롤꾸코드는 `/studio/roll20code/new` 빈 편집기에서 처음 입력할 때 문서를 만들고, 만드는 동안 입력한 내용은 `location.state.r20Pending`으로 넘겨 한 번 반영한다.
- 여러 메시지(2026-11-28): `parse.ts`의 `messageSpans`(질문 안 줄바꿈은 이어 붙임) · `messageSlots` · `imageMessages` · `fontProps`/`setFontValue` · `colorGroups(code, message)`. 미리보기(`ChatPreview`)는 메시지마다 `data-msg`를 달고 누르면 고른다. 테스트용 여러 줄 샘플 3종도 `testSamples.ts`.
- 스타일 프리셋은 하지 않기로 함(2026-11-29 취소).

## 5-2. 수동 저장 (2026-11-28 배포)
- 동기화 계층(`documentSync.ts`)에 `manual` 옵션: 입력은 그대로 IndexedDB 기록, `saveNow()`를 부를 때만 전송(누른 한 번만, 저장 중 입력은 '저장하지 않음'으로 남음), 실패 시 자동 재시도 없음, `discardChanges()`로 버리기. 기록에 `manual: true` → `backgroundSync.ts`가 보내지 않고 상단 목록에 "저장하지 않음 · 열어서 저장"으로 표시. 회귀 테스트는 `documentSync.test.ts`의 '수동 저장' 묶음.
- 화면 부품: `components/document/ManualSave.tsx`(저장 버튼 · 남은 변경 안내), `useManualSave.tsx`(Ctrl+S · useBlocker 나가기 창 · beforeunload · 새 문서 저장 중 입력 넘겨받기 `pendingDraft`).
- 라우터를 `createBrowserRouter`(테스트는 `createMemoryRouter`)로 바꿈 — App 의 `<Routes>`는 그대로.

## 5-3. UI 개편 1 · 2단계 (2026-11-28 배포)
- 공통 틀 · 홈 · 템플릿 목록 · 로그 목록. 색은 의미 토큰(`styles/tokens.css`, 다크는 `theme-dark.css` 맨 위)만 쓴다: `--bg` `--surface` `--surface-2/3` `--text` `--text-muted/faint` `--point(-weak/-line)` `--warn*` `--danger*` `--select-bg` `--chip-blue-*` `--chip-green-*`. 예전 이름(`--gold`, `--green` …)은 새 토큰을 가리키는 별칭으로만 남김.
- 그림자 · 그라데이션 · 세리프 없음, 모서리 4px(`--radius`).
- 선택 표시(사이드바 메뉴 · 분할 버튼 `.segmented`)는 강조 상자(`--select-bg`) + 굵게만, 포인트색 없음.
- `.press-accent`(홈 편집 바로가기 · 편집기 저장): 평소 무채색, 마우스 올림 때만 포인트색. 휴대폰(hover: none)은 `usePressAccent`로 0.16초 강조 후 이동(저장은 곧바로).
- 라이트/다크 전환은 사이드바 설정 > 계정 설정 아래 "화면 전환" 스위치(`Sidebar.tsx`의 `ThemeToggle`, `routes.ts`의 `themeToggle`). 처음엔 기기 설정, 누르면 기억(`folio-theme`).
- 2단계: 편집기(`HandoutStudio.css`, `HandoutCanvas.css` 편집 표시, `roll20Code.css`, `roll20Log.css`, 그림자 DOM 안 `LogPreview.tsx`의 OVERLAY_CSS · `ChatPreview.tsx`)도 토큰만 씀 — 그림자 DOM 은 CSS 변수를 물려받는다. 파일별 다크 덮어쓰기는 없앴고 `theme-dark.css`는 토큰 값만.
- 삭제류 버튼은 `.btn.danger`(중대 경고색 테두리), 목록 휴지통은 `.row-icon.is-delete`(아이콘 색만). 편집기 저장은 `.btn.primary`.

## 6. 참고 자료
- 데이터베이스 설정 절차: `supabase/README.md`
- 화면 기록: `docs/screens/`
- 기획 출처: ChatGPT 기획 대화와 claude.ai 목업 대화. 주요 내용은 `CLAUDE.md`의 "확정된 결정"에 정리되어 있습니다.
