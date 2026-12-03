# 그래픽 V4 통합 기록, 2026-11-30

후보는 당시 main `4b2039780aa39c6bc0580f6519875751bcc74093` 기준입니다. [PR #1065](https://github.com/sjLim91/lifelens-ue/pull/1065)로 제품 중간 통합을 제출했습니다. 단계별 인수 여부는 [진행표](PROGRESS.md)에서 별도로 관리합니다.

## 후보에 포함한 제품 범위

| 영역 | 작업과 근거 |
|---|---|
| G00 기준과 감사 | 고정 Core 저장본, 브라우저 화면, 사각 수역 확인, 실행 수명주기와 저장·쓰기 권한 인계, 파일 분류, 자산 해시 및 재사용 판단. [기준](BASELINE_2026-11-26.md) · [검증표](QA_MATRIX.md) · [파일 705개 기록](AUDIT_INVENTORY.csv) · [시각 자산·소스 감사](evidence/g00/coverage/FILE_AND_ART_AUDIT.md) |
| G01 비교 | Canvas와 WebGL 실험, 지형 선택·자원 계측, 좁은 물길과 둥근 해안 실험. 비교 판단은 여전히 실험입니다. [비교](evidence/g01/README.md) · [성능](evidence/g01/rounded/PERFORMANCE.md) |
| G02 지형 | 선택한 2.5D 현장에 공유 높이 삼각형과 절차적 지면 질감, 이에 맞춘 지형 선택. 화면 4종과 지형 3종. 좌표 선택 7,533건과 공유 꼭짓점 관찰 2,928건 통과. 모바일 크기 소프트웨어 Chromium 605초에서 평균 rAF 초당 35.28회, p95 66.7ms로 목표 50ms보다 느렸습니다. [지형 근거](evidence/g02/acceptance/README.md) |
| G03 수계 | 관찰한 호수와 바다 청크 안의 둥근 물가색, Core 물길이 넓은 수역으로 이어지는 곳의 색이 점차 옅어지는 표현. 3개 비교에서 후보와 기준의 지형 해시가 같았으며 선택 검사 6,463건을 통과했습니다. [수계 근거](evidence/g03/shore/README.md) |
| G06 주민 | 디딤발과 골반 조정, 성인의 방향별 걷기·정지·섬유 채집, 필요할 때 불러오는 상호작용 그림 4종, 2.5D·3D의 섬유 두름옷과 윗옷 재단·천의 역사적 근거. 실제 Core 복원·통제 장면 지시·별도 조작 없는 진행을 구분해 기록합니다. [동작 근거](evidence/g06/walk-rig/README.md) · [복장 근거](evidence/g06/walk-rig/HISTORICAL_CLOTHING.md) |
| 후속에서 별도로 승인된 Core 예외 | 개인의 입을 수 있는 재고로 두름옷 수요 충족 여부를 결정합니다. 창고 재고는 개인 수요를 충족하지 않으며 제작에는 실제 재료가 필요합니다. 네이티브·WASM의 시드 77 자율 실행은 서로 다른 관찰 결과를 냈습니다. 창고 문제는 별도 회귀 검사와 Chromium 저장본 재생으로 검증했습니다. [Core와 브라우저 근거](evidence/g06/walk-rig/core-wrap-personal-demand.json) |

선택한 2.5D 현장은 새 지형과 성인 뼈대를 기본으로 사용합니다. 앱 시작은 기존 렌더러 설정과 대체 규칙을 그대로 따릅니다. 별도 검토가 필요한 현장 이미지 45개의 출처는 아직 확인되지 않았습니다. [파일별 기록](evidence/g00/coverage/asset-origin-decisions.json)에 자산과 도입 출처, 재사용 판단을 남겼습니다. 이 통합에서 재사용 권한을 새로 승인하거나 시각 인수를 기록하지 않았습니다.

G00 감사 잔여, G01 제품 렌더러 결정, G02 p95, G03 더 넓은 수역 검토와 G06 실제 행동 범위·수면·성인이 아닌 주민 그림은 열린 상태입니다. 실물 GPU 측정은 보류했습니다. PR과 main의 실행 환경 배포·Pages 빌드·외부 접속 검사는 통합 및 배포 근거이며 위 단계별 인수 근거와 별개입니다.

## 커밋 목록

기준부터 마지막 구현 변경까지의 이력입니다. 원본 커밋 설명을 유지하며, 하나로 합쳐 병합하는 경우에도 작업 이력을 볼 수 있습니다.

```text
6a9d4c10 docs(graphics-v4): register user-supplied canonical rebuild plan
de65b59c docs(graphics-v4): seed G00 tracked-file ledger with partial source evidence
5527ab60 docs(graphics-v4): record G00 evidence and outstanding gates
bfe4cc05 docs(graphics-v4): pin baseline QA commands and acceptance matrix
f9ea97b1 ci(graphics-v4): run existing real-Core field smoke for G00 and record provenance
60556648 docs(graphics-v4): record real Core baseline and G00 audit evidence
309cc893 docs(graphics-v4): capture remaining G00 Core scenes and atlas measurements
6546d931 docs(graphics-v4): audit field mode lifecycle and sprite fallback
05d88ea6 docs(graphics-v4): expand G00 dispositions and verify sustained cache bounds
84f99b43 docs(graphics-v4): recheck G00 storage ownership and actual sleep placement
d450c29d docs(graphics-v4): distinguish protected sleep fixture and natural baseline
596872cb docs(graphics-v4): compare standalone WebGL and Canvas terrain prototypes
8b1c2a96 docs(graphics-v4): validate boundary picking and choose Canvas experiment baseline
65ade77d docs(graphics-v4): validate isolated Canvas shoreline and downstream junctions
3b6b79c1 docs(graphics-v4): validate curved shore transitions across three Core regions
e629f040 docs(graphics-v4): blend shoreline gradients against sampled land
6a09ccd9 docs(graphics-v4): round large shoreline bends in Canvas replay
36001a25 docs(graphics-v4): measure rounded shoreline mobile cadence
1239ec9c docs(graphics-v4): verify retained heap and browser GPU status
274719eb docs(graphics-v4): verify world writer handoff in Chromium
eb1621b6 docs(graphics-v4): tie field files to tests and art provenance
91ab224c docs(graphics-v4): record audit evidence and asset reuse decisions
1d7ecd06 docs(graphics-v4): verify observer contracts and native resident LODs
32d674c6 docs(graphics-v4): verify live native residents and ground clearance
e0f3accfe docs(graphics-v4): measure live resident motion and slope contact
8683ce01 docs(graphics-v4): compare resident slope contact across LODs
70e8caa9 docs(graphics-v4): prototype resident ground contact and foliage clarity
6917c014 docs(graphics-v4): measure resident correction cost during walking
f3201493 feat(graphics-v4): build shared Core terrain mesh adapter
18694244 feat(graphics-v4): connect terrain material and relief to field observer
f05b8ec3 feat(graphics-v4): default to projected terrain mesh in 2.5D field
9725e586 feat(graphics-v4): add gait foot controllers and bake eight-view walk
e8eb0cd0 feat(graphics-v4): compensate gait pelvis and connect 2.5D rig walk
f88ac91e feat(graphics-v4): harmonize rig walk with illustrated field palette
091ad100 fix(graphics-v4): match adult field tunics across walk and idle
c812b68f fix(graphics-v4): restore original male field wardrobe
cd035d0a feat(graphics-v4): match tunics and render Core-worn fiber wraps
9480f056 fix(graphics-v4): fit field clothing as continuous tunics
15d490dc fix(graphics-v4): fit baked upper clothing to the body
d15da667 feat(graphics-v4): preserve field wardrobe through fiber gathering
a76bd3c4 fix(graphics-v4): give male residents split-leg field clothing
f98b528f feat(graphics-v4): ground fiber wrap texture in archaeological evidence
90effd22 Reference the Tarkhan garment in equipped fibre sprites
12737405 Use the Tarkhan fibre bodice in the native resident renderer
7042b35a Enable the adult rig on the default field and verify Core wrap saves
6807b46c Defer woven wrap atlases until equipped residents are visible
771bc608 Measure wearable wrap demand from personal inventory
0b414511 Use directional adult rig art for field interactions
d342b289 Record terrain zoom, streamed seams and sustained field cadence
a646f595 Round observed shorelines in the projected field renderer
```

원격 PR에는 `e67b9adf`와 `30ebbf75`도 있습니다. 기존 기본 검사에 기록량을 제한한 현장 그리기 추적을 추가하고 증거 파일과 함께 보존하는 변경입니다. 통합 브랜치에 두 커밋을 넣어 기존 PR 근거를 보존합니다.
