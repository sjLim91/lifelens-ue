# 그래픽 V4 진행표
기준: [그래픽 재구축 계획](MASTER_PLAN.md).

> 전체 작업의 현재 상태·인수 판정은 [통합 개발 장부 G00~G12/D 하위 항목](../AUTONOMOUS_ARTIFICIAL_LIFE_PROGRESS.md)을 사용한다. 이 파일의 행동별 매핑, 날짜별 진행표, 검증 자료는 상세 계약·증거 기록이며 별도 현재 완료 장부가 아니다. 변경 시 통합 장부 ID에 증거를 연결한다.

## 2026-12-20 · D07 최대 확대와 급회전

- 이전에는 500ms 진행 중 360ms 직후 목표 쪽으로 몸이 먼저 돌아가고 최대 확대에서 움직임이 보폭 상한을 초과했다. 이제 관측 이동이 끝날 때까지 방향을 유지하고, 몸은 8방향 중간 자세를 거친다. 발은 관측 경로의 실제 각도와 투영 비율을 따르며, 회전할 때 이전 디딤점을 보행 단계와 다리 길이 범위에서 유지한다. 기존 접촉·저장·이동 권위는 그대로다.
- 평지 390×844 투영을 30Hz로 표본화했다. 연령 4종 × 확대 2종 × 외형 4종 × 이동 벡터 8종 × 회전 2종. 연속 두 표본에 모두 지지 중인 발의 중심 이동 거리 평균을 구간별로 계산한 뒤 같은 가중치로 평균했다. 성인의 1배 0.940→0.227, 3.6배 2.806→0.543 CSS px. 3.6배 아동 2.944→1.176, 노년 2.954→1.064, 유아 3.010→1.710. 어린 체형의 최고 속도, 급회전 중 길이 제한, 비탈길 및 기기별 체감은 잔여 검수 대상이다. 수치는 통제한 렌더 계산이며 실기기 측정이 아니다.

## 2026-12-20 · D07 현장 보행

- 3f65b4f 공개본 390×844 Chromium 두 버전 10분 측정 중 3f65b4f의 주민이 그려진 프레임 간격 p95는 33.4ms였다. 5~9분차에는 주민 표본이 없었다. 같은 구현의 로컬 화면에서 별도로 주민 4명을 20초 추적하니 연속 이동 중 약 500ms 간격으로 위치가 바뀌었다. 기존 330ms 자세 유효 시간 뒤 제자리 동작이 섞였다.
- 실제 이동이 확인된 3칸 이내 구간만 최대 500ms 동안 이어 그린다. 목표 지점까지 예측 이동하지 않는다. 활성 이동 도중 550ms까지 자세를 유지한다. Core 접촉 판정은 원래 좌표를 읽고 표시 위치에 선택과 근접 시점을 맞춘다.
- 보행 주기 32단계, 발 디딤과 양발 지지, 무릎 굽힘, 팔과 어깨의 반대 회전 및 체중 이동을 연결했다. 과도한 빠르기를 막기 위해 확대 시 보행 주기 수에 상한이 있다. 급회전, 접촉 즉시 자세 전환, 극단적인 확대에서는 발 미끄러짐이 남을 수 있다.
- 화면 회귀 234건에 실제 위치 사이의 중간점, 일시정지, 조기 방향 전환, 이동 종료, 큰 위치 변화와 영아 예외, 디딤발의 전진 상쇄를 포함한다. Core와 저장 형식 변경 없음.

## 2026-12-19 · D06~D08 2.5D 생활 동작 세분화

- 기존 행동 판정 뒤 실제 지시가 살아 있을 때만 `gestureFor`로 27개 동작을 구분한다. 농경 4종, 건설·보수·증축 3종, 입출고·납품·수거·투입·연료·점화·도구 수리 8종, 재료 정리·가공 8종, 양육 4종이다. 작업별 준비·접촉·회수 자세의 시간과 양손 위치가 다르다. 동작의 접촉 구간은 화면상의 표현이며 결과나 실제 진행률을 앞당기지 않는다.
- 섬유 덧옷의 상태는 유효한 착용 자료에서만 읽는다. 품질 0.7 이상은 이중 가장자리와 자수, 내구도 0.35 미만은 닳은 끝단과 덧댐으로 표현한다. 기본복 네 가지 재단은 인물별 표현이며 직업이나 물품의 증거로 사용하지 않는다. 새 외부 자산은 없다.
- 시드 77 새 게임을 18,000분 관찰했다. 시작 후 31·46·151·601·691·1051·1156·1726·3091·6811·13821분 저장 시점의 주민 자료를 실제 그리기 경로로 재생해 정리·점토·섬유·납품·시공·석기·다듬기·마찰·결속·증축·인출을 확인했다. 27종 전체는 통제 입력으로 검사했다. 생업별 새 Core 규칙, 모든 동작의 자연 발생, 모바일 실기기 품질은 인수 범위에 포함하지 않는다.
- Web 화면 회귀에 27종 × 8방향 × 28프레임의 양발 위치와 손 경로, 중단·수령증·상태 전환, 복장과 캐시 키를 추가했다. Chromium에서 350개 프레임으로 전신과 그림자 112쌍의 재사용을 확인했고 교체 이후 79쌍을 새 캔버스와 대조했다.

## 2026-12-19 · D05~D08 주민의 2.5D 외형과 동작

- `e06f573` 기준. `FieldResidentMotion`의 실제 행동과 방향, 일시정지 시계를 그대로 받아 `FieldSpriteAtlas`에서 현장 전용 Canvas 2D 원화를 생성한다. `field-figure-*.ts`는 이번에 직접 작성한 그림과 관절 좌표로 외부 이미지, 도구나 추가 다운로드가 없다. 기존 리그 시트는 호환 경로에 남긴다.
- 정면·측면·후면과 대각선에서 팔의 앞뒤 순서를 바꾼다. 이동 20단계, 먹기·마시기·씻기·채집·돌보기·가르치기·대화·경작·제작·시공·작업 28단계, 서기·수면 16단계, 경계 자세 및 정적인 낮은 자세. 앉은 영아, 옆으로 누운 수면과 일반 자세를 구분한다. 도구 채집과 목재 운반은 확인된 손에만 기존 표시를 연결한다.
- 건강·감정·임신은 관측된 단계와 값에서만 읽는다. 중립 기본복과 실제 착용한 섬유 덧옷을 구분한다. 전신 192×224, 그림자 96×112, 최대 112칸. 주민 수나 시뮬레이션 시간을 기준으로 무한 축적하지 않는다.
- `node web/tests/presentation/run.mjs` 및 채집·건설 접촉과 보관 동작 회귀. 검사용 각도·단계 조합과 자연 발생을 분리한다. 기존 공통 행동에 속한 모든 세부 직업별 모션, 맹검 판독과 휴대전화 실기기 장기 성능은 미인수. 3D·Core 저장·실제 행동 조건은 변경하지 않는다.

## 2026-12-08 현재

### G06/G07 주민·동물 행동 모션 점검 (#1179)

[승인 지침](https://github.com/sjLim91/lifelens-ue/issues/1179) 기준입니다. 그래픽·UI 10% 안에서 G04 무료 자산·rig·atlas를 우선 재사용합니다. G02/G03/G04 선행 인수와 G06/G07 전체 상태는 바꾸지 않습니다. 충돌 없는 감사·자산 준비·격리 검증만 병렬 선행합니다.

| 순서 | 기존 항목 | 먼저 확인할 행동(실제 실행/단계가 있는 경우) | 상태 |
| --- | --- | --- | --- |
| 1 | G06·G07 | 주민 사냥·채집·실제 도구·배변·발명·건축, 탐색의 이동/관측 분리. 포식자의 추격·공격·포획 구별. | 코드 대조 중. 매핑 후보를 실제 화면 결함 또는 Core 기능으로 확정하지 않음. |
| 2 | G06 | 안기·먹이기·목욕·배변 도움·재우기·놀이·교육·훈육·돌봄, 기술 전수·제작·실험·건설·수리의 대상과 자세. | 단계·대상 계약 확인 후 실제성이 있는 동작만 보완. |
| 3 | G06·G07 | 농경·연료/점화/제련·수거·보관/회수/운반·먹기/마시기·위로/화해/교역, 동물 섭식·번식·출생·사망. | 지속 단계인지 이벤트인지 구분. 단계가 없으면 모션 미지원 또는 이벤트 표시. |

정식 목록은 행동별로 **Core 실행점·단계·대상·도구 → 공급 자료 → 활성 2.5D/3D 매핑 → 기존 자산/전용 필요 → 판정과 다음 작업 → 증거**를 적습니다. 판정은 전용, 근거 있는 공통, 미연결, 이벤트만, Core 정보 부족, 미구현입니다. 정지 개체에 이동을 꾸미거나 인벤토리 보유만으로 사용을 표시하지 않습니다. 새 행동 PR은 이 진행표에 대응 표시 여부와 미지원 이유를 남깁니다. 세부 검증은 [G06/G07 검증표](QA_MATRIX.md#g06g07-행동-모션-검증)를 따릅니다.

#### G06 주민: 행동 → 활성 경로 대조

감사 기준: main `9369d8ecf00122a33aa5988c63024eef0b354a50`. 실질 권위: `Simulation::observeResidentPresentation` → `WebClientBridge.cpp` → `ResidentPresentationDirective`; Core 각 목표와 실제 결과는 그 밖의 실행/이벤트 계약. phase=Moving은 의도가 아니라 측정된 변위가 있을 때만 디딤. DTO Interacting은 맨몸 동작, 대상/도구의 정합성, 실제 접촉 및 성공을 각각 보장하지 않는다.

활성 제품 연결: `render-mode.ts`는 `?view=2.5d`/field → `FieldObserverRenderer`/FieldResidentMotion + native atlas, `?view=3d`/기본 → `ResidentWorldLayer`/semantic motion + vendor 또는 authored rig로 연결한다. 지역도/비상 safe Canvas는 같은 모션 인수의 일부로 보지 않았다. 2.5D Core 발점과 관찰 상태를 사용하며 정상/구조/기상 가시성은 별도. 3D 행위는 측정 변위/짧은 실제 걸음 잔여시간, 정확한 현재 생산 노드·시설·저장소 또는 물리 목표를 검증한 뒤 본 모션을 선택한다. 리그 에셋이 적재 실패하면 idle/ground-only로 내려갈 수 있다. 아래 ‘전용’은 매핑 또는 보유 클립 증거이며, 모든 변형·성별·시드의 스크린샷이나 실제 자연 발생까지 증명하지 않는다.

| 실제 Core 타입/행동 | 현장 2.5D | 3D | 분류 / 인수 조건 |
|---|---|---|---|
| None / Idle / 미지원 / 비활성 또는 완료 후 | 기본 대기 | 기본 대기 | 실제 현장 진행 아님 |
| 모든 Moving (Physical/사회/생산/육아/기술 전수/교역/탐색/Hunt 포함) | 연속 변위 기반 걷기 | 보간 변위 기반 걷기, 실제 운반 증거 때 carry | 공통 보행이 타당. 타깃만 있거나 순간이동·고속 점프에서 가짜 걸음 금지. 별도의 추격·운반 품목이나 주행 상태를 계획으로 추정하지 않음 |
| Physical Eat | eat→consume | consume; 배치 대상/재고 검사 | 공통 섭취, 어떤 식품인지 입·손 접촉·실제로 먹는 양까지는 별도 |
| Physical Drink (용기/물체/자연 수원) | drink→consume | consume + 실물/인벤토리/자연 수원 검증, 확인된 용기의 prop | Eat와 같은 핵심 atlas/clip; 음수/식사/물 뜨기를 구별하는 전용 본 동작 미흡 |
| Physical Sleep (기존 가구/보호 시설/노출/비상) | 방향·생애 단계별 실제 누운 atlas | 지지 높이에 맞춘 눕기/기상·전환 | 전용 수면; 저강도 자세는 공유 가능, 환경/발점 동일 여부 별도 |
| Physical Wash (정수 수원/용기/Sink) | wash | natural wash vs object interact; 목표/재고 검증 | 2.5D 전용 wash 계열이지만 세부 목표 미변별, 2.5D는 3D만큼 시설/재고를 교차검증하지 않음 |
| Physical UseToilet (Toilet/지정 구역/비상 위치) | 미연결 idle | 지정/비상/실물 검증 뒤 crouch | P1 2.5D 누락; 3D 공통 웅크림이며 위생·배설 세부 본 동작은 미구현 |
| Social None, Approach, Avoid, Repair, Comfort | Approach/Repair/Comfort→talk, Avoid 상호작용 없음 | talk/reconcile/comfort, Avoid 상호작용 없음 | 실제 근거리 상대 필요. Repair는 talk clip, Comfort는 가벼운 동의/대화계열; 관계 결과는 이벤트·별도 |
| Parenting Feed, Bathe, ToiletAssist, Hold, HealthCare | care 공통 | care 공통 + 기존 일부 caregiver–child 실접촉 보정 | 실제 근거리 아동 필요; 다섯 행동을 구별하지 못함. 영양/물/배변 장소·의료 효과를 리그가 생성하지 않음 |
| Parenting PutToSleep, Comfort | talk 공통 | comfort 공통 | 보호자 제스처; 실제 아동 수면은 아동 자신의 수면 상태에만 연결 |
| Parenting Play | talk 공통 | talk 공통 | 전용 놀이 게임이나 장난감 미지원 |
| Parenting Educate, Discipline | teach 공통 | teach 공통 | 실제 상대 확인; 교육/훈육 의미 구분 미흡 |
| KnowledgeTeaching (실제 기법 또는 material composition 시연) | teach | teach | 합당한 일반 설명 동작, 기법·구조 시범을 구분하지 못함; learned/실패는 학습 결과 계약 |
| Trade (상대, 왕복 전달) | 가까운 상대에서 talk (공통) | 상대 interact, 실제 운반 시 carry, 반환은 상대 미존재라 별도 교환 모션 X | 상품/손 인계 실제 접촉 전용 미구현; 양방향 거래를 말하기만으로 완료 처리 금지 |
| Gather PlantFood | 별도 수확 atlas | harvest | 전용/부분 분리, 유한 Core 자원 |
| Gather Stone, Flint, CopperOre, TinOre, IronOre* | 공통 광물 atlas | 공통 gatherMineral | 동일 채집 방식 묶음 타당. IronOre는 렌더 매핑 존재가 자연 획득·정제 구현 증거 아님 |
| Gather Wood/Fiber/Clay | 공통 ground gather | WoodReach/Fiber low harvest/Clay 저상 동작 등 | 2.5D 나무·섬유·흙이 구별되지 않음; 3D 일부 에셋 공유. 보유 장비만으로 찍기·벌목 금지 |
| Gather Water | generic gather | interact + 현재 용기/실제 수원 근거의 prop | 퍼 담는 별도 골격/손 접촉 미검증 |
| Gather 실제 장착 구조 도구 | 검증된 token과 실제 artifact 부분·내구도로 2D prop; 등록 gather 리그 로드시에만 | 검증된 Core activeArtifact + 실제 대상/범위일 때 prop | Core 선택 장비만 허용; 장비 작업의 구체 궤적/충돌·그립·결과는 미검증. Core artifact 없는 맨손과 구별. 2.5D proximity/자원 ID·종류만 검사하여 3D의 현재량/access 위치 검증보다 약함 |
| Store / Retrieve / DeliverMaterial | work 공통, 실제 운반 load gait 없음 | store/retrieve 각 턴 + 이동 중 실제 운반 prop/carry; Deliver→store | 저장 실연과 회수의 전용 정합성 추가 필요; 내용물은 Core 수량 |
| Facility Plan | idle | prospective site crouch | 건축 동작이 아닌 계획 지점/검토, 건물 생성 가짜 연출 금지 |
| Facility Work / Repair | 두 항목 build 동일 | construct/repair semantic 분리, 골격 에셋 일부 공유 | 접촉/손동작 검증 및 건설과 수리 차별 필요 |
| Facility Plant / Water / Tend / Harvest at CultivatedPlot | tend 공통 | plant; water (용기 없으면 interact); tend; harvest | 3D는 일부 전용·공유 혼재, 2.5D 미변별; 등록된 실제 경작지에서만 작동 (3D active/Operational 교차검증) |
| Facility Fuel / Ignite / CollectCharcoal | work 공통 | fuel/ignite/collect; 파츠/클립 공유 | 실제 FirePit/Furnace 목표 확인; 불꽃·연료/숯 소비는 결과 상태만 반영 |
| Facility LoadSmeltCharge / CollectMetal | work 공통 | loadFurnace/collect; 낮은 손작업 공유 | 실제 Operational Furnace에서만; 금속/재료 상태나 온도는 Core 권위 |
| Craft (실제 WorkSurface 또는 token+technique가 있는 현장 없는 직접 작업) | craft | craft (장소 없는 Craft는 별도 strict local gate) | 공통 제작, 구조물/아이템/기술별 손결 검증 없음 |
| Experiment (현재 장소의 기술·발명 기본) | WorkSurface 또는 일부 명시 로컬 craft 공유; 나머지 실험 idle | target verified 일반 experiment; 로컬 무대 없는 Experiment는 기본 idle | 로컬 구조 조합, 수리, 기록/읽기, 가열 등 통합 세부 연결 없음. DTO에는 Core의 실험 enum 자체가 없음 |
| ExperimentKind 세부 (StrikeStone, HaftSharpFlake, FrictionWood, TwistFiber, ShapeClay, DesignateSanitationArea, DigSanitationPit, OrganizeStockpile, ShapeDiggingStick, HaftStoneHammer, SmeltCopperOre, CultivatePlantFood, SmeltTinOre, AlloyBronze, CastBronzeAxe, CastBronzePick, WeavePrimitiveWrap, ComposeMaterials, RepairArtifact, RecordArtifact, HeatWithArtifact, ReadArtifactRecord) | 위 매핑 외 독립 상태·모션 미지원 | 위 매핑 외 독립 상태·모션 미지원 | 도구/재료/시설이 실제 있어도 어떤 세부 실험 중인지, 성공했는지는 분리해야 함. `facilityAction`으로 확정된 제련·작업만 위 행 해당 |
| Explore | 실제 변위 걷기, 도착 뒤 idle | 실제 변위 걷기, 도착 뒤 idle | 이동은 실재. 관측 제스처에 대한 단계·대상 접촉 근거 없음. 탐색 완료/발견은 이벤트만. 가짜 작업/채집 모션 미연결 유지 |
| P1 주민 Hunt baseline | 미연결 | 생산 타깃 whitelist 실패 + semantic 미연결 | baseline 정적 증거 |
| P1 주민 Hunt 후보 [#1200](https://github.com/sjLim91/lifelens-ue/pull/1200) | 대상 지향의 낮은 맨몸 주시 자세, 동일 방향/의상 atlas 재사용 | 동일 대상 지향 저상 주시 골격, 별도 authored clip | pending active token, 근접한 정확한 살아있는 관측 Hare/Deer ID 및 위치 일치. 적합한 target 부재/이탈/취소/완료/Explore에는 전이하지 않음. 실제 공격, 명중, 도구 장비, 도축·소비는 표시하지 않으며 진행 중/결과를 혼동하지 않음 |
| Civilization Hunted/HuntFailed, Gathered/Stored/Retrieved/Explored/Crafted/Discovered/Rediscovered/ExperimentFailed | 이력/사건 의미, 일부 기존 production 렌더러가 tokenless legacy 상태도 소비 | 같은 문제. Hunt 후보만 pending token 요구 | 결과 이력은 지속행동이 아님; 다른 경로의 토큰 요구/종료 감사 필요 |
| 출산/사망/가정·관계 전이/지식 획득 등 | 이벤트형 별도 일부 / 골격 미구현 | life event 또는 사회 cue 별도, 지속 골격 행동과 불일치 | 이벤트 순간에만 표현. 이벤트를 며칠 지속하는 포즈로 승격하지 않음 |
| 도축·조리·미확인 사냥 타격/동물 배변·가축화 등 | 미구현/지원 권위 없음 | 동일 | Core typed 실행과 관측 계약 증거 없이 모션 추가 금지 |

검증/소스 위치: Core `UtilityAI.h`, `SocialUtility.h`, `Parenting.h`, `CivilizationDecision.h`, `Civilization.h`, `ContextAction.h`/`ContextActionRuntime.cpp`, `WildlifeSubsistence.h`, `Simulation.cpp`, `WebClientBridge.cpp`; Web `render-mode.ts`, `observer-engine.ts`, `field-observer-renderer.ts`, `field-resident-actions.ts`, `field-resident-presentation.ts`, `field-rig-actions.ts`, `field-asset-atlas.ts`, `resident-world-layer.ts`, `resident-semantic-motion.ts`, `resident-motion-library.ts`, `resident-authored-motion.ts`, `resident-production-context.ts`, `resident-interaction-context.ts`, `artifact-presentation.ts`, `resident-props.ts`.

#### G07 동물: 행동 → 활성 경로 대조

Core의 `WildlifeObservation.h`는 살아 있는 개체·좌표·종·나이·설명 행동을 내보냅니다. 명령 토큰·추적 대상·공격/포획 단계·사체는 내보내지 않습니다. 활성 2.5D는 방향별 기존 atlas, 근거리 3D는 기존 CC0 동물 rig 또는 절차적 원형을 사용합니다. 3D 원거리 정적 자세는 근거리 모션과 별개입니다.

| Core 현재 종/단계 | 활성 2.5D와 근거리 3D | 분류/남은 사항 |
| --- | --- | --- |
| 토끼 `Hare`, 사슴 `Deer`: Rest / Roam / Forage / Flee | 정지/휴식과 섭식 자세, 관측된 이동의 걷기/도주. 수사슴 뿔은 기존 별도 변형. | 휴식·섭식·도주 계열 매핑. 영양 획득이나 포식 결과는 모션 자체가 아님. |
| 늑대 `Wolf`, 호랑이 `Tiger`: Rest / Roam / Flee / Hunt | 휴식, 걷기/달리기, 움직이는 경우의 기존 추격 걸음. 정지 Hunt는 대기. | Hunt는 현재 추격 가능 상태입니다. 실제 공격·명중·포획·접촉 감지인지 화면에서 알 수 없습니다. |
| 담수어 `FreshwaterFish`: Swim | 실제 담수 위치의 물고기 전용 수영; 고유 자산과 수면/수심 제약. | 전용 이동. 별도 포식/사망 단계 미노출. |
| Drink | 두 렌더러의 아틀라스/선택기는 예약된 자세를 보유. | 현재 Core `wildlifeBehavior`가 반환하지 않으므로 실행 지원으로 세지 않습니다. |
| 번식·출생·포식/자연사·섭식 결과와 사람 접촉 부상 | 살아 있는 개체 추가·제거 등의 상태 변화만 관찰. 일간 결과/실제 접촉 기록이 있는 것과 몸의 애니메이션 권위는 구분. | 이벤트 또는 내부 집계, 활성 지속 단계 없음. 정확한 발행 시각·개체·대상·실제 위치와 중복방지 열쇠가 있는 읽기 전용 전달 없이는 단계 모션을 만들지 않습니다. |
| 멀리 건너뛴 관측의 Hunt/Flee | [#1199](https://github.com/sjLim91/lifelens-ue/pull/1199): 2.5D·3D의 이전 Core 관측과 새 관측을 각각 확인하고, 중간 경로를 알 수 없으면 이동 대신 새 점에 표시하는 후보. | 기존 구간의 자연 모션은 유지. 타격/포획 모션 추가가 아닙니다. 실제 모드 기본 구동 및 렌더 회귀와 장시간 시각·성능 인수는 별개입니다. |

근거: Core `WildlifeEcology.h`·`WildlifeObservation.h`, 웹 `field-observer-renderer.ts`·`field-wildlife-motion.ts`·`wildlife-layer.ts`·`wildlife-motion.ts`·`native-wildlife.ts`. 위 주민·동물 표는 정적 전수 대조입니다. 매핑을 가리키는 증거이며 모든 상태의 실제 브라우저 캡처 또는 자연 발생을 증명하지 않습니다. 해당 기준의 누락/후보와 현행 연결의 차이는 아래 재대조를 따른다. G06/G07 전체 인수 상태는 유지합니다.

#### 현행 main 재대조: 행동 권위·복장·전환 (D-01~D-04)

재대조 기준 `9d970df5c04d44c359d5df98b1df24aea4bfa1fe`. 위 표는 당시 기준 전수 대조이며 아래가 현행 차이입니다. 이 표는 기존 G06/G07·D-01~D-04 및 G04 자산 검증에 증거만 연결합니다. 새 작업 항목·완료 건수·전체 인수로 세지 않습니다. 새 저장의 첫 진입 기본은 classic 3D, 명시 `?view=2.5d`/field와 저장된 설정은 현장 Canvas입니다. 지역 및 legacy/강제 안전 모드는 모션 인수에서 분리합니다.

- **실행 권위(D-04):** `ContextActionKind`는 None·Social·Civilization·Parenting·KnowledgeTeaching·Trade입니다. `PresentationActionKind`는 이에 Physical을 추가하며, phase는 Idle·Moving·Interacting입니다. 물리 계획 `ActionType` FindObject·Reserve·MoveTo·Use·Release·Idle·EmergencyUse 중 탐색/예약/해제는 별도 몸 동작이 아니며, MoveTo와 Use/EmergencyUse는 목표/도착/실제 사용 조건을 함께 봅니다. 토큰과 issuedMinute는 발행 증거입니다. Interacting은 근접/실행 후보이지 해결 완료·자원 이전·실접촉의 증거가 아닙니다. tokenless legacy 결과 DTO도 Interacting일 수 있습니다. 실제 실적은 Core commit 결과·발행 시각·ID·양으로만 확인합니다. 취소/대상 이탈·사망/완료/새 토큰은 기존 진행 동작 및 prop을 재판정합니다. G06/G07 단계가 진행 중이어도 한 행동의 회귀를 통과한 경우만 기록합니다.
- **주민 누락 보완(D-01):** #1200 Hunt는 이제 양 경로에서 가까운 실제 살아 있는 Hare/Deer의 정확한 ID·위치·pending action token에만 주시 자세입니다. 타격·도축·식사·장비 사용은 아님. #1204 UseToilet은 2.5D에서 실제 Core 접점, 사용 시간 및 Toilet 예약/활성 지정 구역/실제 비상 좌표를 확인한 중립 `restLow`로 연결됩니다. 3D는 목표 검증 후 공유 crouch입니다. #1202는 실험 종류 enum을 현재 비만료 발행 토큰에 한해 읽기 전용으로 내보냅니다. #1210 Portable Repair는 `RepairArtifact`의 실제 유일 소유 대상·상태에만 기존 빈손 작업을 재사용하며 장비 착용·공중 도구·수리 성공을 뜻하지 않습니다. 나머지 세부 실험/도구 궤적·건설 접촉·Explore 관측/발견은 위 행의 미변별 또는 이벤트 조건을 유지합니다.
- **사회·돌봄·운반(D-02):** 위 Social의 None/Approach/Avoid/Repair/Comfort 외 SocialIntent::FamilyPlanning이 추가됐으며, Core가 해당 pending 관찰 자세를 비활성으로 돌려줍니다. 결혼·임신·출생 결과 등을 상호작용 애니메이션으로 꾸미지 않습니다. 보호자 복귀/아동 같이 이동과 실제 Holding은 한 장면의 집행·두 ID·안전한 현재 좌표 증거에서 독립적으로 확인합니다. #1231은 실제 목재·경로·입고 토큰에 맞춘 부분 운반이며 임의 재고 소유는 arm prop이나 보행의 근거가 아닙니다. 기존 Parenting 10종 및 KnowledgeTeaching·Trade는 상단 공통/생략 분류를 유지합니다.
- **복장과 애니메이션(D-02/G06, 자산은 G04):** `observeResidentCivilization`은 현 정책상 유효한 본인 소유 `Fiber/PrimitiveWrap` 중 최고 quality를 기존 `wornGarment`로 보고합니다(이 관찰 계약은 스택 선택이며 별도 착탈 행동·착용 슬롯·열 관련 시스템의 존재 여부를 증명하지 않음). `WebClientBridge` 보고를 2.5D `field-resident-presentation.ts`와 classic3D `resident-authored-garment.ts`가 각각 사용합니다. 반환값의 품목·재질·양·품질·내구도 검증을 통과한 관찰 옷만 새 외형을 적용합니다. 기본 무채색 안전 덮개·장식은 Core 복장·제작/보유·착용의 증거가 아닙니다. 기존 rig/atlas 유지, 연령·방향·가림·손/지면/아이 접촉, 동작·정지·수면/기상 동안의 옷 판독성과 클리핑, 취소/제거/소진·저장 후 복원·안전 모드/로딩 실패를 같은 자연 저장에서 먼저 비교합니다. 통과하기 전에는 외형이나 착용 자체로 다음 단계 및 생존 효과를 추가하지 않습니다.
- **수면 전환(D-02/G06):** [#1243](https://github.com/sjLim91/lifelens-ue/pull/1243), main `34c637b6`. 자연 시드 2, m1588→1589 실제 한 칸 도착에서 2.5D 대기→걷기→수면이 대기→수면으로 바뀌었고, m1802→1803 같은 좌표 수면→대기는 유지했습니다. 전후 Core 저장 일치. [비교 실행](https://github.com/sjLim91/lifelens-ue/actions/runs/48041060620), [자료](https://github.com/sjLim91/lifelens-ue/actions/runs/48041060620/artifacts/16158733520). [병합본 Pages](https://github.com/sjLim91/lifelens-ue/actions/runs/48041691086)·[외부 실행](https://github.com/sjLim91/lifelens-ue/actions/runs/48041859463) 성공. 모바일 크기 에뮬레이션이며 모든 생애 단계·옷·3D·실물 모바일 인수 아님.
- **동물 전환(D-03/G07):** [#1251](https://github.com/sjLim91/lifelens-ue/pull/1251), main `7c2b7766`. 자연 시드 16616437913577436908, m1440→1441 같은 Hare의 같은 좌표 Flee→Rest에서 2.5D 이동 잔상만 제거합니다. m539→540 좌표가 실제 바뀐 Rest는 양쪽 동일하게 이동했습니다. 전후 저장 일치. [비교 실행](https://github.com/sjLim91/lifelens-ue/actions/runs/48046023722) · [공식 Web](https://github.com/sjLim91/lifelens-ue/actions/runs/48044862483). [병합본 Pages](https://github.com/sjLim91/lifelens-ue/actions/runs/48052145054)·[외부 실행](https://github.com/sjLim91/lifelens-ue/actions/runs/48052335611) 성공. 기존 다섯 종과 enum Rest/Roam/Forage/Drink/Flee/Hunt/Swim 유지(Drink 미발행). Herbivore Roam은 현재 `wildlifeBehavior`에서 반환하지 않지만 실제 좌표 보행은 생길 수 있습니다. 설명 태그와 좌표 이동은 다른 채널입니다. #1199 관측 단절, #1251 같은 좌표 정지 수정을 Core의 동시 이동 스케줄·추격/접촉/공격/포획 단계·섭식/번식/출생/사망 모션의 구현으로 세지 않습니다.
- **검증 순서:** 렌더 모드별 기존 자산과 namespace, 발행→실제 도착→현재 대상과 단계→중단/결과/복원에서 지속 애니메이션과 일회 사건을 구분합니다. 동일 공개 WASM·자연 저장·관측 간격에서 2.5D/3D를 각각 촬영하고, 없는 권위에 그릴 게 없어야 하는 부정 대조(대상 부재, 미도착, 실패, 취소, 로딩 실패)를 둡니다. 강제 안전 모드는 세계 복원 대조만 하며, 모바일 크기 캡처는 물리 기기 및 10분 p95 인수를 대체하지 않습니다.

- **씻기 전환(G06/D-02):** [#1290](https://github.com/sjLim91/lifelens-ue/pull/1290) `4b5cffa6` 병합. 실제 `Physical/Wash/Interacting`, 남은 동작 틱, 실제 주민·대상 좌표가 일치할 때에만 보행 잔상을 해제한다. 같은 관측의 실제 한 칸 이동과 일회 접촉은 [#1297](https://github.com/sjLim91/lifelens-ue/pull/1297) 별도 후보이며 실제 이동·발 위치·기존 휴식 자세와 새 전용 애니메이션은 구분한다.
- **생성 자원 위치(G05/G10):** [#1287](https://github.com/sjLim91/lifelens-ue/pull/1287) `119413a4` 병합. 지원하는 좌표 생략 구형 확장의 실제 생성 위치로 관찰 범위를 계산한다. 실제 원점 자원과 좌표가 있는 자료를 임의로 옮기지 않는다.
- **파종 전 시설(G08/D-06):** [#1294](https://github.com/sjLim91/lifelens-ue/pull/1294) `0f65d2f9` 병합. 동일 활성 Chromium에서 미파종만 빈 고랑, 파종/돌봄 이미지는 보존했다. 손·도구 접촉 또는 시설·모션 전체 인수는 아니다.

### 공식판 반영과 G02 인수 구분

- **공식판:** [GitHub Pages](https://sjlim91.github.io/lifelens-ue/) 한 곳만 사용합니다. 현장↔지역 전환 외에 주소 직접 이동·새로고침·뒤로 가기의 저장 복원도 [#1159](https://github.com/sjLim91/lifelens-ue/pull/1159)에서 수정해 배포했습니다. 브라우저가 종료되기 전에 최신 상태를 기록할 기회가 없던 경우까지 보장하지는 않습니다.
- **수면·동물 정합성:** 육상동물의 부적절한 물 진입을 [#1160](https://github.com/sjLim91/lifelens-ue/pull/1160)에서 수정했습니다. [#1164](https://github.com/sjLim91/lifelens-ue/pull/1164)의 공식판에서 강·개울·호수·습지의 물고기가 인접한 실제 담수 칸으로 이동하며, 모바일 크기 브라우저에서 확대·이동·저장 복원 뒤에도 좌표가 유지됐습니다. [#1156 원본 제보](https://github.com/sjLim91/lifelens-ue/issues/1156)와 정확히 같은 저장본은 확인하지 못했으며, 이 배포는 G03 전체 인수가 아닙니다.
- **카메라 조작 개선 배포:** [#1172](https://github.com/sjLim91/lifelens-ue/pull/1172)에서 관찰 범위가 한 칸 줄어드는 터치 구간의 처리 시간 중앙값을 277→42ms로 줄였습니다. [#1173](https://github.com/sjLim91/lifelens-ue/pull/1173)에서는 범위가 한 칸 넓어질 때 새로 보이는 지형만 읽어 두 시험 월드의 화면 자료 갱신 중앙값을 각각 302→120ms, 127→58ms로 줄였습니다. [2.5D 공식판](https://sjlim91.github.io/lifelens-ue/?view=2.5d)에서 새 파일과 정상 실행을 확인했습니다. 전체 드래그 속도, 실제 휴대폰 재생률 또는 G02 시각 인수 수치는 아닙니다.
- **G02 진행 중:** 능선 메시의 좌표 오차를 줄였던 실험은 화면에서 능선·골짜기를 더 잘 읽는다는 근거가 부족해 적용하지 않았습니다. 지형의 표시·선택·저장을 고정한 채 카메라 조작의 반복 비용을 줄이는 일과 지형 시각 판독성 인수를 구분합니다. G04는 별도 자산 준비이고, 후속 단계의 인수는 건너뛰지 않습니다.

### 오늘 비교하고 적용하지 않은 지형 후보

| 후보 | 실제 브라우저 확인 | 판정 |
| --- | --- | --- |
| 실제 높이 표본을 더 잘 따라가도록 일부 내부 꼭짓점 이동 | 공개 Core, 다섯 장면, 세 배율, 전후 30개 화면. 지면 선택 868개에서 오차나 뒤집힌 면이 없었고 고정 시험 저장이 같았습니다. | 일부 높이 오차는 줄었지만 두 능선이 눈에 띄게 읽히지 않아 **미적용**. |
| 관측된 건조 고지대 암석 분포에 따른 새 바닥 재질 | 여섯 장면, 세 배율, 전후 36개 화면. 물이 있는 구획의 내부 표본 14,125곳과 지면 선택, 고정 저장은 같았습니다. | 가까이서 갈라진 무늬가 자연 암반보다 포장처럼 보여 **미적용**. |

- **다음 단계:** G02 시각 기준은 그대로 남겨둡니다. G04는 원본·이용 조건·동작별 접지와 방향을 확인하는 자산 준비만 병행합니다. G03 통합이나 주민·동물 화면 교체의 승인으로 보지 않습니다.

## 2026-12-03 기록

**G00 기술 기준선과 G01 개발 경로 선택을 검증했습니다. G02 지형은 격리 상태에서 개발합니다. 실제 제품 통합·시각 인수·배포는 별개입니다.** [G00 판정](G00_EXIT_REVIEW.md)과 [첫 좌표 검증](evidence/g01/CURRENT_COORDINATE_COMPARISON.md). [렌더러·이미지 감사](evidence/g00/CURRENT_MAIN_AUDIT_DELTA.md), [605초 성능 측정과 그래픽 장애 후 저장](evidence/g00/CURRENT_BROWSER_2026-12-03.md), [실제 Core의 주민·호랑이 화면](evidence/g00/CURRENT_726_FIELD_BASELINE.md)에서 최근 근거를 확인할 수 있습니다. 현장↔지역 버튼은 최신 저장을 기다리도록 고쳤고 배포판에서도 되감김 없이 확인했습니다. 브라우저에서 안전 모드 주소로 직접 이동하는 별도 경로에서는 마지막 저장 시점으로 게임 시간 18분이 돌아갔습니다. [호랑이 이미지 해상도 비교](evidence/g00/CURRENT_726_TIGER_ATLAS_EXPERIMENT.md)는 실험입니다. 배포 자산은 바꾸지 않았습니다.

### G02 현재: 지형 기술을 확인했고, 시각은 아직 인수하지 않았습니다

- **확인한 것:** 실제 Core 높이의 세부 메시·선택 일치와 청크 이동을 격리 후보에서 확인했습니다. 하천 옆 마른 땅만 바꾸는 시험은 396,756회 지면 선택 결과와 물·경계 보호 표본 15,289곳의 색을 유지했습니다. [물길 주변 검증](evidence/g02/G02_MIXED_CHANNEL_BANK_PROOF.md)
- **남은 것:** 가까이서 실제 비탈과 능선·골짜기가 자연스럽고 선명하게 읽혀야 합니다. 낮춘 카메라는 원거리 선택에 오차가 생겼고, 높이 음영·암반색·지형 자체 그림자는 개선 폭이 작아 기본값으로 쓰지 않았습니다. G03의 물 모양은 별도이며 아직 통합하지 않습니다. [능선·골짜기 비교](evidence/g02/G02_RIDGE_VALLEY_DISPLAY_STUDY.md) · [지형 자체 그림자](evidence/g02/G02_HORIZON_OCCLUSION_STUDY.md)
- **모바일 성능과 배포:** 어떤 결합 후보는 고지대의 프레임 간격을 줄였지만 해안의 긴 작업이 늘었습니다. Canvas가 실제로 그린 속도는 약 14회/초이며 30fps를 검증하지 않았습니다. 제품 기본값과 배포는 바꾸지 않았습니다. [고지대·해안 결합 비교](evidence/g02/G02_COMBINED_FIELD_CHECK.md)

### G04 병행 준비: 그림과 지면의 접촉

[나무·바위 접지 비교](evidence/g04/G04_SCENERY_CONTACT_STUDY.md)에서 6개 화면의 그림 432건의 위치·순서와 지면 해시를 유지하면서, 분리돼 보이는 타원 그림자를 땅 가까이로 옮겼습니다. 자산 외형·사용권·전체 스타일과 G04 통합은 별도입니다.

### G01 최신 확인 범위

- [렌더러 기술 결정](ADR-001-RENDERER.md): 읽기 전용 Core 장면과 공유 삼각형 Canvas를 V4 개발 경로로 선택했습니다. [앞면 선택·경계 검증](evidence/g01/G01_SHARED_SURFACE_BROWSER.md), [실험 모드·안전 전환](evidence/g01/G01_SCENE_CONTRACT_DRAFT.md), [마우스·터치 조작](evidence/g01/CURRENT_REGION_DRAG.md)은 실제 제품 전환과 구분합니다.

- [지역 지도에서 그린 지면의 선택 비교](evidence/g01/CURRENT_BROWSER_GROUND_SELECTION.md): 9,500점 중 한 칸 초과 오차는 기존 3,397건, 그린 면 후보 219건입니다. 접힌 면의 기존 추정 경로가 남아 있습니다.
- [지역 지도에서 실제 두 손가락·휠 확대](evidence/g01/CURRENT_REGION_TRUSTED_ZOOM.md): 한 칸 이내로 같은 땅을 유지한 지점이 기존 3/24에서 화면 배율로 직접 보정한 시험 24/24로 바뀌었습니다. 저장·Core·기본 모드·배포는 변경하지 않았습니다.
- 기술 결정 기록과 화면 계약을 확정하기 전에는 후속 단계를 정식 통합하지 않습니다. 극단 확대·이동과 지면 선택 예외는 별도로 검증합니다.

### G00 최신 확인 범위

[인수 근거 및 남은 확인](G00_ACCEPTANCE_GAPS.md)에서 마스터플랜의 요구사항과 최신 증거를 연결했습니다.

- [크기·확대·현장↔지역 반복 검사](evidence/g00/CURRENT_REPEAT_MODE_RESIZE.md): GitHub 자동 검사에서 크기·확대 12회, 화면 버튼 전환 8회를 확인했습니다. 전환 시 같은 월드와 최신 저장을 유지했고 단일 쓰기 탭만 있었으며, 지형 텍스처는 최대 38개(상한 112개)였습니다.
- [화면 전환 후 JavaScript 메모리](evidence/g00/CURRENT_MODE_HEAP_RECOVERY.md): 진단용 메모리 정리 후 현장 약 9.91~10.32MB, 지역 약 8.59~8.60MB였습니다. 이 짧은 Chromium 시험은 실제 기기·GPU·브라우저 전체 메모리나 누수 부재를 보장하지 않습니다.
- [개울 위치 분석](evidence/g00/CURRENT_STREAM_STRIP_TRACE.md)에서 파란 띠가 Core의 실제 물길과 맞는 것을 확인했습니다. [색만 바꾼 두 후보](evidence/g00/CURRENT_STREAM_COLOR_COMPARISON.md)는 띠 자체를 없애지 못해 배포하지 않았습니다. [선택 주민 가림 수정](https://github.com/sjLim91/lifelens-ue/pull/1087)은 배포됐고 통제 장면을 검증했습니다. 자연 발생 주민 겹침 장면은 별도입니다.
- [실제 그리기 주기](evidence/g00/CURRENT_FIELD_DRAW_CADENCE.md): 100ms 현장 그림 갱신과 500ms Core 읽기가 기본 약 12회/초의 원인입니다. 시험용 40ms는 실제 약 24.67회/초였지만 p95 54.8ms이고 긴 작업이 늘어 적용하지 않았습니다.
- [네 화면 조작](evidence/g00/CURRENT_FOUR_SCREEN_OBSERVER_CONTROLS.md) 및 [주민 그림 36개](evidence/g00/CURRENT_RESIDENT_RIG_ATLAS.md)의 현행 사용 분기를 확인했습니다.
- **남은 인수:** 안전 모드 직접 주소·새로고침·방문 기록의 되감김은 [별도 재현](evidence/g00/CURRENT_DIRECT_BROWSER_CHECKPOINT.md)되었으며 제품 조건에 남아 있습니다. 최초 참고 이미지와 자산 사용권, 일부 자연 발생 장면, 생활 자세·접촉의 검토가 남아 있습니다. 승인 없는 자산 재사용이나 기본 렌더러 전환은 하지 않습니다.

## 2026-11-30 기준 기록

기준 `main`: `4b2039780aa39c6bc0580f6519875751bcc74093`. 시작 시 비교 결과 커밋 0개, 파일 0개 차이였습니다. 작업 브랜치는 `graphics-v4/g00-baseline-audit`입니다. [통합 기록](INTEGRATION_2026-11-30.md)에 적용 범위, 근거, Core 변경 승인, 남은 인수 조건을 기록했습니다.

| 단계 | 상태 | 근거 및 남은 일 |
|---|---|---|
| G00 | 진행 중 | 기준이 당시 `main`과 일치했습니다. 실제 Chromium 기본 검사와 고정 시드 캡처를 통과했습니다. 사각 수역을 재현하고 Canvas 그리기 기록과 대조했습니다. 실제 Core의 하천·기복·정착지·평원·눈 장면을 추가했습니다. SVG 대체 이미지와 동작 이미지 좌표를 확인하고 현장·지역 화면의 수명주기를 측정했습니다. 목록에 기준 파일 705개의 판정을 기록했습니다. [범위 보고서](evidence/g00/coverage/README.md)에 지형 재생, GLB 초기 경계, 덧그리기, WebGL 장애 전환 근거가 있습니다. 저장 되감김, 여러 탭 간 단일 쓰기 권한 전환, 수면 이미지 기준점을 추가 검증했습니다. 통제된 실내 수면과 자연 발생 탐색 결과는 별개입니다. [브라우저 증거](BASELINE_2026-11-26.md)와 감사 목록에 남은 조건을 적었습니다. |
| G01 | 실험만 진행 | 브라우저 실행 순서를 바꿔 비교하고 경계 선택·수명주기를 검증한 뒤, 다음 독립 실험의 기준으로 Canvas를 선택했습니다. 수계 실험에서 관찰된 범위와 연결을 유지했습니다. 정식 통합과 기술 결정 기록은 승인 전입니다. 이 시점의 실물 GPU 측정은 사용자가 보류했습니다. [실험](evidence/g01/README.md) · [수계 비교](evidence/g01/water/README.md) · [둥근 물가와 성능](evidence/g01/rounded/PERFORMANCE.md) |
| G02 | 진행 중 | 선택된 2.5D 현장에 높이를 공유하는 지형 메시와 절차적 재질을 적용했습니다. 지형 3종, 화면 크기 4종, 지형을 새로 불러오는 이동 2회에서 선택과 경계를 확인했습니다. 지면 캐시는 소프트웨어 Chromium에서 605초 동안 평균 rAF 48.35회/초, p95 33.4ms였습니다. 실기기와 추가 환경은 미검증입니다. [인수 근거](evidence/g02/acceptance/README.md) |
| G03 | 진행 중 | 2.5D 지형에 둥근 물가 색상 전환과 넓은 수역에 닿는 하천의 점진적 전환을 적용했습니다. 실제 Core 장면 3개에서 지형 식별·선택·이음새를 검증했습니다. 해안·하천·습지·호수 화면을 확대·이동하며 도형을 확인했고 눈·비·폭풍·밤을 촬영했습니다. 각진 물가와 잘린 하천 끝은 곡선 경계와 점진적으로 좁아지는 표현을 Core 범위 안에서 사용합니다. 비교 화면과 후속 브라우저 관찰 5건을 보존했습니다. [물가·하천 개선](evidence/g03/shore-channel/README.md) · [추가 검사](evidence/g06/field-scene-coverage/README.md) · [근거](evidence/g03/shore/README.md) |
| G04 | 미착수 | 선행 단계가 인수되지 않았습니다. |
| G05 | 미착수 | 선행 단계가 인수되지 않았습니다. |
| G06 | 진행 중 | 선택된 2.5D 현장에서 성인의 방향별 동작 그림을 기본 사용합니다. 걷기·서기·섬유 채집 외에 돌봄·교육을 포함한 상호작용 자세 10종을 추가했습니다. 필요할 때 불러오는 이미지 묶음 4개는 기존 색상과 복장을 공유합니다. 통제 장면과 실제 사용 경로의 범위를 따로 기록했습니다. 성인의 옆으로 눕는 자세는 실제 2.5D 수면에 적용됩니다. 네이티브 3D 접촉 검사는 경사·침구 통제 장면에서 나이 4단계를 통과했습니다. 2.5D 수면 외형 6개 그룹에서 그리기 검사 192개를 통과했습니다. 실제 Core의 자연·준비 시작 조건에서 성인과 다른 나이 세 그룹의 수면 및 나머지 상호작용 자세를 확인했습니다. 아기와 걸음마기 수면은 그리기 검사 근거만 있습니다. [추가 검사](evidence/g06/field-scene-coverage/README.md) · [보행 근거](evidence/g06/walk-rig/README.md) |
| G07~G12 | 미착수 | 선행 단계가 인수되지 않았습니다. |

## 검증 기록

- 최초 감사 브랜치 `f9ea97b14a8499189014d33a5f975306a2dc364d`의 웹·검사·Core·WASM 소스는 기준과 동일합니다. 문서와 현장 시각 검사 절차만 달랐습니다.
- 이전 GitHub DNS 문제를 이 세션에서 해소했습니다. 배포 WASM 쌍은 공개된 체크섬과 일치했습니다.
- [기준 화면과 검증](BASELINE_2026-11-26.md)에 실제 Core 화면, 사각형 재현, 검사 범위와 빠진 항목을 기록했습니다. [감사 목록](AUDIT_INVENTORY.csv)은 파일별 근거와 남은 검토를 담고 있습니다.
- [파일·이미지 감사](evidence/g00/coverage/FILE_AND_ART_AUDIT.md)에서 렌더 모듈 12개를 각각의 회귀 검사에 연결했습니다. 현장 자산 45개 모두 이력과 SHA-256을 확인했습니다. 검토 기록에서 래스터 출력 25개의 원본 제작 근거를 찾지 못했습니다. 기준 705개 파일 지문이 일치했고 우선 항목 13개를 로컬 근거에 연결했습니다. 사용권이 문서화되지 않은 현장 이미지 45개는 V4 재사용에서 제외합니다. 별도 자산 25개는 사용 조건과 재사용 여부를 기록했습니다.
- 관찰 화면 계약 검사 11종 통과. Chromium에서 네이티브 성인 자산의 UV·뼈대·상세도 3단계를 확인했습니다. [관련 감사 항목 39개](evidence/g00/coverage/FILE_AND_ART_AUDIT.md#observer-contracts-and-resident-lod-follow-up)
- 실제 Chromium 시드 77의 두 저장 시점에서 Core 주민 4명을 네이티브 모델에 연결했습니다. 평평한 별도 통제 장면에서 생애 4단계를 측정했습니다. 조사한 실제 카메라에서는 식생이 주민을 가렸습니다. [주민 근거](evidence/g00/coverage/FILE_AND_ART_AUDIT.md#live-core-residents-and-life-stage-ground-clearance)
- 실제 시드 77의 이동에서 걷기·운반과 얕은 발 지형 관통을 관찰했습니다. 같은 장면의 세 거리에서 재현했습니다. 기존 3D 카메라에는 식생 가림이 남습니다. [이동·경사](evidence/g00/coverage/FILE_AND_ART_AUDIT.md#live-walking-slope-contact-and-silhouette-visibility)
- 독립 주민 화면 실험은 비교 장면에서 확인된 발 관통을 제거하고 보이는 주민 픽셀을 늘렸습니다. 후속 측정은 발 표본 120개, 주민 4명의 CPU 진단 p95 3.9ms였습니다. 브라우저 호출이 드문 구간이 있어 보폭 전체가 자연스럽게 이어지는지는 미검증입니다. 정식 통합은 계획의 선행 조건을 따릅니다. [실험 근거](evidence/g00/coverage/RESIDENT_PRESENTATION_PROTOTYPE.md)
- 실제 Core 기반의 공유 지형 메시를 웹 렌더러에 만들고 G01 비교에 연결했습니다. 모바일 크기 Chromium 실행 6회에서 도형, 수역 범위, 선택 결과 보존을 확인했습니다. [메시 근거](evidence/g01/terrain-adapter/README.md)

## 다음 작업

1. 활성 경로·역할·기준 판정을 바탕으로 파일별 동작과 검사를 검토합니다. 과거 기록과 생성된 증거는 보존합니다.
2. 기존 현장 참고 이미지 비교와 문서화되지 않은 사용권은 자료를 확보하면 다시 확인합니다. WebGL 장애 시 자동 저장 오류와 모드 이동 되감김은 검사표에 남깁니다.
3. G00 인수 전에는 G01의 정식 렌더러 결정을 확정하거나 후속 단계를 정식 통합하지 않습니다. 현장 지형 기본값은 사용자 요청으로 전환했습니다. G01 실험 실측은 별도로 보존합니다.
