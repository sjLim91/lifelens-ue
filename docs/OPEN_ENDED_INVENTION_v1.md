# LifeLens Open-ended Invention / Emergent Artifact v1

## 2026-12-21 S13 자발적인 개인 설계 기록

- 살아 있는 자녀가 있거나 두 차례 배운 주민이 직접 제작에 성공하고 두 번 이상 사용한 설계를 보존하려 한다. 사용 횟수, 성실성, 학습 능력이 기존 행동 선택에 반영된다. 안전한 작업 조건과 다른 행동과의 경쟁은 계속 적용한다.
- 기존 기록판이 있으면 먼저 사용한다. 없으면 점토, 나무 순서로 개인 비축량을 넘는 재료 하나에 직접 새긴다. 기존 RecordArtifact 명령이 7분 경과한 뒤에도 보유량·설계·동기·보관 여유를 확인한다. 개인 기록 하나만 생긴다. 사회적 사실·기관·별도 빈 기록판을 만들지 않는다.
- 통제 검사 test_family_record_production은 나무 소모와 비축, 점토 우선, 중복·부족·사망, 작업 중 저장 재현을 다룬다. 생성 버전 4의 시드 20 새 게임 120일에서 주민 4가 112972분에 설계 15171401966717868459를 남겼다. 기존판 같은 구간에서는 기록이 없었다. 한 사례로 일반 보급률이나 자연 상속을 판정하지 않는다.

## 2026-12-20 S13·S14 실물 기록의 상속과 재현

- 일일 사망 판정이 모두 끝난 시점에 사망자가 소지한 설계 기록만 처리한다. 계보상 자녀 중 실제 격자 거리 2 이내이고 학습 가능한 상태인 주민이 대상이다. 해당 설계를 이미 재현할 수 있거나 같은 기록을 갖고 있거나 보관·학습 여유가 없으면 제외한다. 가까운 순서, 동률이면 주민 ID 순서로 한 명에게 원본을 옮긴다. 대상이 없으면 사망자에게 남는다. 사망자의 기술, 제작물, 재료는 지급하지 않는다.
- 다른 사람이 쓴 기록은 소지자의 호기심과 학습 능력, 앞선 학습 경험에 따라 읽기 점수가 오른다. 사망이나 세계 전체의 지식 보유 인원을 판단에 쓰지 않는다. 성인 작업 조건과 기존 명령 정산을 유지한다. 처음 보는 설계는 최소 60분 간격으로 두 번 읽어야 재현 가능해진다. 이후에도 재료와 제작 성공이 필요하다.
- `test_record_inheritance`는 시드 2041에서 계보·위치·나이·욕구·숙련과 부모의 기술·기록 매체를 설정한다. 원본 작성에 기록판 한 개를 소비한다. 분리·비혈연·중복·동시 사망과 형제 경쟁을 검사한다. 720분 인계 직후 지식 없음, 772·847분 판독, 899분 점토 3단위 소비와 제작, 1486분 같은 실물 사용을 확인했다. 인계 직후 저장본을 복원해 사용 시점의 바이트를 비교한다.
- `ll_invention_audit`는 시작 후 태어난 주민 중 관측한 인원, 학습 연령, 양쪽 모두 학습·작업 상태가 허용되는 부모와 거리 2 이내 접촉, 노동 연령 도달을 각각 고유 인원으로 센다. 시간당 한 번 표집하므로 짧은 접촉을 놓칠 수 있다. 신뢰·보유 도구·수업 완료는 접촉만으로 알 수 없다. 기록판 생산·장기 보급 빈도와 자연 출생 세대의 기술 확산은 별도 인수 대상이다.

## 2026-12-20 S12 실물 전수와 학습자의 재현

- 정기 교육 외에도 15분마다 재현 가능한 설계의 실물을 두 번 이상 사용한 교사가 가까운 주민을 찾는다. 신뢰·개방성·건강·생활 단계·활동 여유와 경로를 검사한다. 이어지는 두 번째 시범과 자녀를 우선한다. 한 주민을 동시에 여러 교사가 예약할 수 없다.
- 실제 접촉 6분과 시범 간격 60분을 유지한다. 자녀도 같은 조건을 거치며 근로할 수 있는 연령이 돼야 직접 제작한다. 배운 설계에 필요한 원료가 부족하면 기존 채집 행동에 수요를 반영한다. 첫 복제 전 실제 실패 두 번까지 한정해 연습을 우선한다. 완성한 실물을 직접 써 본 주민이 다른 이에게 다시 시범을 보일 수 있다.
- 생성 버전 4, 시드 20의 새 게임 30일에서 주민 2의 실물을 주민 4가 17556분과 20271분에 배웠다. 22664분 점토 3단위로 같은 설계를 제작하고 23030분 사용했다. 기준판에서는 31686분과 43206분에 배운 뒤 30일 내 재현하지 않았다. 시드 20은 사례이며 확산율의 추정치가 아니다.
- `test_artifact_apprenticeship`은 가족·신뢰·초기 실물·출생 시각과 후속 만남 두 번을 설정한 통제 실험이다. 부모에게 배우는 도중 저장·복원, 성년 이후 채집·제작·사용, 다른 주민에게 전수, 그 주민의 별도 제작·사용을 실물 ID로 검증한다. 전원 전파, 자연 출생 세대의 장기 보급은 별도 인수 대상이다.
- D08은 활성 명령의 설계 ID와 현재 가능한 단일 점토 그릇이 일치할 때만 `formingClayBowl`을 내보낸다. 2.5D 양손 성형 동작은 이때만 미완성 점토를 표시한다. 완료나 취소 후에는 제거한다. 저장 필드를 추가하지 않는다.

## 2026-12-20 A-03/S11 필요와 사용 경험에서 실제 개량까지

기존 설계 탐색은 실제로 사용한 물건의 기능이 좋아지는 변형을 찾았다. 그러나 주민은 행동을 선택할 때 다른 실험이나 채집에 비해 이 변형을 얼마나 자주 쓸지 고려하지 않았다.

- 재현할 수 있는 원형을 최근 이틀 동안 서로 다른 시각에 두 번 이상 사용한 기록이 있어야 한다. 용기는 해당 설계로 처리한 양이 보유 중인 전체 운반 용량을 넘는 정도를 본다. 물과 식량 등 운반 도구 사용량이며 물 부족을 직접 측정한 값은 아니다. 손잡이는 최근 작업량과 측정된 베기·파기 성능 개선 폭을 곱한다.
- 이 값은 기존 후보 한 건의 행동 점수에 최대 0.45를 더한다. 실제 제작 실패 뒤에는 그 이전 사용량이 다시 가산되지 않는다. 이미 재현 가능한 변형에는 추가 점수가 없다. 기본 실험은 기존 조건으로 여전히 가능하다.
- 재료 확보, 생존 우선순위, 대기 시간, 실제 작업 명령, 완료 시점 재검사와 비용은 기존 경로를 따른다. 같은 채집 배율을 가진 실물 운반구 사이에서 온전한 운반 칸이 더 많은 쪽을 먼저 쓴다. 배율과 채집량 공식은 유지한다.
- 검증은 생성 버전 4의 새 게임을 사용한다. 회귀 검사 `test_practiced_work_demand`는 시드 2041의 주민 2가 작은 그릇을 세 번 사용한 시점에서 기존 설계·재료·사용 횟수를 유지하고 사용 기록만 제거한 읽기 전용 비교군을 둔다. 원본 세계의 주민 행동은 조작하지 않는다. 자연 전수와 장기 채택률은 별도 검증 대상이다.

## 2026-12-20 A-03/S11 실사용에 따른 개량

재현 가능한 설계를 실제 사용한 주민은 기존 설계에서 부품 한 곳만 한 단위 키워 비교한다. 손잡이는 베기 또는 파기 성능이 좋아져야 하고, 용기는 온전히 담을 수 있는 단위가 늘어야 한다. 재료가 없거나 다른 보유 도구가 더 유용하면 탈락할 수 있다. 개량안은 원형의 친숙도를 선택에 한 번만 반영하고 성공 이력과 확률은 새 설계 기준으로 계산한다. 실제 재료와 소요 시간, 손실과 실패 위험은 기존 조합 실험이 담당한다.

첫 용기 실험은 보유 용기와 동종 시도·시범·사용 이력이 없고 큰 설계는 한 번, 작은 설계는 두 번 시도할 재료가 있는 경우, 실패 위험이 개인의 위험 감수 성향보다 높으면 한 단계 작은 크기로 시작할 수 있다. 최소 한 단위를 담아야 한다. 큰 용기의 가능성은 실험 우선순위에만 남는다. 물건과 비용·기록은 실제 시제품에만 귀속된다.

- 통제 CTest의 시드 2는 두 학습자의 재현·개량에 모두 성공하는 경로를 검증하도록 골랐다. 실물 시범을 두 번 받고 복제한 도구를 채집에 사용한 뒤 다음 변형을 시험한다. 손잡이 길이 1→2→3, 원료 3→4→5단위, 새 도구의 점토 채집 배율 1.407→1.453→1.500이다. 정수로 반올림된 수확량이 매번 늘어난다는 뜻은 아니다. 용기 변형 20회는 14회 성공·6회 실패, 모두 재료를 지불했다.
- 초기 후보에서는 점토 3단위로 2단위 시제품을 만들면 재시도에 부족한 1단위가 남았다. 이 후보의 시드 874213954 기억 기반 채집 인수가 실패했다. 시드별 예외 없이 재시도할 재료가 남는 경우로 조건을 좁혔다. 점토 4단위 통제 실험에서는 20회 중 실패 4회 모두 다음 유료 실험을 실행했다. 실패 직후의 중복 요청은 거절했다.
- 수정 후 세대 4 새 게임 시드 1~64를 각 10일 동안 매시간 관찰했다. 사용 이력이 있는 주민·설계 조합은 시제품 예산 조정 전후 각 19건으로 같았다. 이 표본에서는 자발적 연속 개량을 확인하지 못했다.
- 원형과 새 설계의 연결은 통제 실험에서 대조했다. 영구 계보 필드와 새 행동은 추가하지 않았다. 저장 형식은 그대로다. 기존 `ComposeMaterials` 실험과 주민의 발명과 제작 지식 관찰 경로를 사용한다.

## 목적

이 문서는 LifeLens에서 주민이 **개발자가 미리 정의한 Recipe 목록만 따라 제작하는 것이 아니라**, 필요·호기심·환경·재료·물성·과거 경험을 바탕으로 실험하고, 현실 역사에 존재하지 않았던 형태의 물건이나 도구까지 스스로 만들어 사용할 수 있게 하는 canonical 설계 기준이다.

이 문서는 `docs/CIVILIZATION_PROGRESSION_v1.md`의 Experiment / Discovery / Crafting 방향을 구체화한다.

핵심 원칙:

`Problem / Need`
`→ Observation`
`→ Material selection`
`→ Structural combination`
`→ Experiment`
`→ Physical/functional result`
`→ Failure or useful effect`
`→ Memory / Belief / Technique`
`→ Reproduction`
`→ Naming / Teaching / Cultural adoption`

LifeLens의 발명은 **미리 존재하는 아이템 이름을 해금하는 과정이 아니라, 실제 기능을 가진 artifact가 시행착오를 통해 출현하는 과정**이어야 한다.

---

## 1. 허용되는 발명의 범위

주민은 다음을 만들 수 있어야 한다.

- 현실세계에 존재하는 일반적인 도구와 유사한 물건
- 현실 역사에서 다른 시대/문화에 존재했던 형태와 유사한 물건
- 개발자가 정확한 Recipe로 미리 등록하지 않은 조합
- 현실에서 흔히 쓰이지 않는 구조지만 주어진 물성과 물리 규칙 안에서 기능하는 도구
- 특정 LifeLens 세계에서만 등장하는 독특한 문화적 artifact

예:

`높은 곳의 열매를 따기 어려움`
`→ 긴 나뭇가지 사용`
`→ 실패`
`→ 끝에 무게를 추가`
`→ 섬유로 돌을 결합`
`→ 당기기/치기 실험`
`→ 채집 효율 증가`
`→ 반복 성공`
`→ 해당 사회의 전용 채집 도구로 정착`

그 결과물이 현실세계의 기존 도구와 정확히 일치할 필요는 없다.

---

## 2. 금지되는 방식

다음 방식은 LifeLens의 기본 발명 모델이 아니다.

- `TechLevel >= 3`이면 자동으로 특정 도구 해금
- 모든 캐릭터가 처음부터 전체 Recipe 목록을 알고 있음
- 재료 없이 이름만 가진 아이템 생성
- 실험 없이 확률 한 번으로 완성품 즉시 생성
- 한 사람이 발견하면 전 세계 주민에게 즉시 전역 해금
- 물리적/세계적 근거 없이 마법처럼 기능이 생김

즉:

`새 아이템 이름 생성 → 성능 부여`

가 아니라

`재료 + 구조 + 연결 + 가공 + 사용 방식 → 실제 성능 결과 → 주민이 기능을 학습`

이어야 한다.

---

## 3. Artifact는 이름보다 구조가 먼저다

새로운 도구/artifact의 최소 표현은 이름이 아니라 **구성 구조와 기능적 속성**이다.

예시 데이터 방향:

### Material parts
- Wood / Branch
- Stone / Flake
- Fiber / Rope-like binding
- Bone
- Clay
- Metal
- Hide
- 기타 발견 가능한 재료

### Geometry / role
- Handle
- Edge
- Point
- Head
- Container
- Surface
- Joint
- Counterweight
- Frame
- Flexible section

### Connection
- Loose placement
- Binding
- Slot / insertion
- Adhesion
- Interlocking
- Fastening
- Heat joining
- 기타 문명이 발견한 연결 방식

### Functional properties
- Mass
- Length / reach
- Sharpness
- Hardness
- Flexibility
- Brittleness
- Impact force
- Cutting potential
- Digging potential
- Carrying capacity
- Heat resistance
- Water containment
- Durability
- Stability
- Efficiency

실제 구현은 단계적으로 단순화할 수 있지만, **artifact의 기능은 가능한 한 구성과 물성에서 파생**되어야 한다.

---

## 4. 물리적으로 가능한 세계 안에서만 발명한다

Open-ended라고 해서 제한이 없는 것은 아니다.

허용:
- 역사적으로 실제 존재하지 않았던 형태
- 개발자가 미리 예상하지 못한 조합
- 특정 세계에서만 나타난 독특한 도구

금지:
- 현재 LifeLens 물리법칙에 없는 반중력
- 아무 에너지원 없는 무한동력
- 재료 특성과 무관한 순간이동 장치
- 전제 지식/재료/에너지 없이 현대 기술이 갑자기 출현

향후 LifeLens 세계의 물리 규칙이 확장되면 가능한 발명의 범위도 그 규칙 안에서 확장될 수 있다.

---

## 5. 발명은 문제에서 시작한다

실험 동기는 단순 `Invent()` 랜덤 이벤트가 아니다.

입력 예:

- Hunger / Thirst / Cold / Hygiene / Safety
- 반복적인 작업의 높은 effort
- 자원 접근 실패
- 기존 도구 파손
- 환경 오염
- 운반 한계
- 저장/부패 문제
- 건축 실패
- 관찰한 자연 현상
- Curiosity
- 다른 주민의 행동 관찰

예:

`반복적인 야외 배변 → 오염 증가 → 불쾌감/회피 → 지정 위치 사용 → 구덩이 시도 → 덮기/배수 시도 → primitive sanitation artifact`

발명은 기존 환경 consequence 시스템과 직접 연결된다.

---

## 6. Experiment cycle

한 번의 실험은 최소한 다음 중 일부 결과를 남긴다.

- Success
- Partial success
- No useful effect
- Breakage
- Material loss
- Injury/risk
- Unexpected property discovery
- Secondary use discovery

실패도 학습이다.

예:

`돌 A + 충격 → 산산이 깨짐`

은 단순 실패가 아니라:

- 이 재료는 brittle하다.
- 특정 충격 방향에서 날카로운 파편이 생길 수 있다.
- 손으로 직접 잡으면 위험하다.

같은 Memory/Belief/Material Knowledge의 근거가 될 수 있다.

---

## 7. 기능 검증이 이름보다 우선한다

처음 만들어진 artifact는 주민도 그것이 무엇인지 완전히 이해하지 못할 수 있다.

초기 상태 예:

- Unknown object
- Experimental combination
- Useful for cutting?
- Useful for reaching?

반복 사용을 통해 기능이 검증되면:

- Cutting tool
- Digging tool
- Container
- Hunting tool
- Construction tool

같은 functional concept가 형성될 수 있다.

따라서 내부 artifact identity와 문화적 이름을 분리한다.

---

## 8. 주민/문화가 이름을 붙일 수 있다

artifact가 반복 사용되고 사회적으로 공유되면 이름이 생길 수 있다.

단계 예:

`Experimental Artifact #41`
`→ 민재가 반복 사용`
`→ 다른 주민이 모방`
`→ 공동체에서 기능 인식`
`→ 별칭/명칭 형성`
`→ 문화적 표준 도구`

서로 떨어진 집단이 같은 문제를 다른 방식으로 해결하면 **서로 다른 형태와 이름의 도구**를 가질 수 있다.

향후 언어 시스템이 발전하면 명칭도 문화/언어별로 분화될 수 있다.

---

## 9. 개인 지식과 사회 지식은 분리한다

새 도구를 한 사람이 만들었다고 전 세계가 제작법을 알면 안 된다.

가능한 knowledge level:

- Observed artifact
- Saw successful use
- Understands purpose
- Understands materials
- Can reproduce poorly
- Can reproduce reliably
- Can improve design
- Can teach others

전파 경로:

- 직접 목격
- 모방
- 설명
- 시범
- 공동 작업
- 부모 → 자녀
- 스승 → 학습자
- 기록/교육 체계

발명자의 사망이나 지식 전파 실패로 제작법이 사라질 수도 있다.

---

## 10. Variation / mutation / improvement

도구는 한 번 발견된 형태로 영구 고정되지 않는다.

복제 과정에서 다음이 달라질 수 있다.

- 재료
- 길이
- 무게
- 결합 방식
- 날/끝 형상
- 부품 수
- 제작 정밀도

변형 결과가 더 좋은 성능을 보이면 새로운 variant가 문화에 퍼질 수 있다.

즉 발전은:

`Artifact A unlock → Artifact B unlock`

보다

`A → 복제 변형 → A1/A2/A3 → 실제 성능 비교 → 선택/전파`

에 가깝다.

---

## 11. Multi-purpose artifact

하나의 도구는 개발자가 지정한 한 가지 `ToolType`만 가질 필요가 없다.

예:
- 날카로운 돌: cutting + scraping + drilling 가능성
- 긴 막대: reaching + leverage + defense + digging 가능성
- 용기: water storage + seed storage + transport

주민은 제작자가 의도하지 않았던 **secondary use**를 발견할 수 있다.

이것은 새로운 발명의 출발점이 될 수 있다.

---

## 12. 환경과 그래픽 표현

새 artifact가 실제 세계에 존재하면 Unreal에서도 시각적으로 존재해야 한다.

원칙:

`Core authoritative artifact structure/state`
`→ World physical representation`
`→ Unreal visual assembly`

가능한 표현 전략:

- modular mesh parts
- procedural/parametric assembly
- predefined primitive visual grammar
- material/size/attachment variation
- LOD / simplified distant proxy

중요:
- 그래픽 mesh가 artifact 기능의 authority가 아니다.
- Core 구조/물성이 먼저이고 그래픽은 이를 표현한다.
- Save/Load 후 같은 artifact state에서 동일/호환 visual을 재구성한다.
- Android에서는 완전한 arbitrary geometry 생성보다 modular assembly를 우선할 수 있다.

이 원칙은 `docs/WORLD_ENVIRONMENTAL_VISUAL_FEEDBACK_v1.md`와 동일한 authority 철학을 따른다.

---

## 13. Persistence

발명품과 관련 지식은 Save/Load 이후에도 유지되어야 한다.

저장 대상 방향:

- Artifact stable id
- 구성 재료/부품
- 연결/가공 상태
- 주요 물성/내구도
- 위치/소유자/보관 위치
- creator/discoverer provenance
- 사용 기록 또는 학습에 필요한 요약 정보
- 알려진 기능
- 개인별 knowledge/skill state

Save/Load가 artifact를 일반 prefab 이름으로 축약해서 독특한 구조를 잃게 해서는 안 된다.

---

## 14. Determinism

동일 WorldSeed + 동일 상태 + 동일 입력/사건 순서에서는 발명 실험 결과도 재현 가능해야 한다.

랜덤성은 허용하지만 Core deterministic RNG 또는 명시적 deterministic roll을 사용한다.

Unreal frame timing, mesh 이름, Actor 생성 순서가 발명의 성공 여부를 결정하면 안 된다.

---

## 15. 기존 Recipe 시스템의 역할

Recipe 자체를 완전히 금지하는 것은 아니다.

Recipe/Technique는 다음을 표현할 수 있다.

- 이미 학습된 안정적 재현법
- 문화적으로 표준화된 제작법
- 복잡한 공정의 압축 표현

하지만 최초 발견 단계에서는 Recipe가 원인이 아니라 **실험 성공 결과를 기억/표준화한 산물**이어야 한다.

즉:

`Recipe → 발명`

보다

`실험/발명 → 재현 성공 → Technique/Recipe 형성`

이 canonical 방향이다.

---

## 16. Observer 표현

Observer는 모든 내부 계산을 보여줄 필요는 없지만 의미 있는 발명 사건을 읽을 수 있어야 한다.

예:

- `민재가 새로운 재료 조합을 시험하고 있습니다.`
- `민재의 실험 도구가 절삭 작업에서 효과를 보였습니다.`
- `서윤이 민재의 도구 사용법을 모방했습니다.`
- `이 도구의 변형이 공동체에서 반복 제작되기 시작했습니다.`

선택한 artifact에서는 향후:

- 구성
- 재료
- 발견자
- 주요 기능
- 내구도
- 누가 사용법을 알고 있는지
- 문화적 보급 정도

등을 확인할 수 있다.

---

## 17. 구현 단계

Open-ended Invention은 한 번에 완전 자유형 물리 시뮬레이션으로 구현하지 않는다.

### Phase A — property-driven experiment
- Material property 모델 강화
- problem/need에서 experiment intent 발생
- 소수 component role / connection grammar
- 기능 결과 계산
- 성공/실패 Memory 형성

### Phase B — Emergent Artifact
- stable artifact id
- multi-part composition
- durability / wear / breakage
- discovered affordance/function
- personal reproduction knowledge

### Phase C — Cultural reproduction
- imitation / teaching
- variant 제작
- technique standardization
- 지식 손실 / 재발견

### Phase D — Open-ended improvement
- artifact variation selection
- multi-purpose discovery
- 복합 도구
- construction/machine component로 확장

### Phase E — advanced emergent engineering
- 여러 artifact/기계 부품 간 상호작용
- 에너지/힘 전달
- 생산설비
- 새로운 사회별 기술 계통

---

## 18. 완료 기준

최종적으로 LifeLens의 발명 시스템은 다음 질문에 YES라고 답할 수 있어야 한다.

1. 개발자가 정확한 완성품 Recipe를 등록하지 않아도 유용한 새 도구가 출현할 수 있는가?
2. 같은 문제를 서로 다른 세계/주민이 다른 구조로 해결할 수 있는가?
3. 기능이 재료·구조·사용 결과에서 파생되는가?
4. 실패가 다음 실험의 지식으로 남는가?
5. 발명자의 지식이 자동 전역 해금되지 않는가?
6. 다른 주민이 관찰/학습/모방해야 기술이 퍼지는가?
7. 도구가 변형·개선·퇴화할 수 있는가?
8. 발명품이 실제 World에 존재하고 그래픽으로 표현되는가?
9. Save/Load와 세대 교체 뒤에도 artifact/지식 역사가 이어지는가?
10. 현실 역사에 없던 형태라도 LifeLens 물리 규칙 안에서 기능하면 존재할 수 있는가?

---

## Canonical causal loop

`Need / Problem / Curiosity`
`→ Observe environment/material`
`→ Hypothesis`
`→ Combine / shape / process materials`
`→ Experiment`
`→ Physical result`
`→ Success / partial success / failure`
`→ Memory + Belief + Material Knowledge`
`→ Repeated use`
`→ Artifact function recognized`
`→ Reproduction technique`
`→ Teaching / imitation`
`→ Cultural adoption`
`→ Variation / improvement`
`→ New problems and new inventions`

이 루프를 훼손하는 단순 전역 Tech Unlock 또는 Recipe-only 구조를 LifeLens의 기본 문명 발전 모델로 사용하지 않는다.

## 측정·실험과 독립 재현: 장기 계약

실제 Artifact 실험·실물 기록·시범의 기반을 재사용한다. A-15는 관측 문제→측정 조건/도구·오차/지식 접근→유한한 가설·비교→실제 노동/설비/기회비용→실패·반증·재현→기록과 믿음 갱신을 담당한다. 예산·인력/조직·기록·전승·실제 가동은 A-11/12/13/14를 연결하고 같은 역할을 추가하지 않는다.
- 재료·도구·에너지 부족이나 협력 거절은 실험 미착수와 실제 자원을 지불한 실패로 구분한다.
- 지식/실물 기록이나 시범에 접근하지 못한 독립 주민에게 결과를 무료 제공하지 않는다. 이미 알고 있는 경우도 실제 가동을 막으면 지식은 남되 생산은 멈춘다.
- 기존 설계의 동일 이름을 복제했다는 사실과 조건을 재현해 실제 물리 효과를 검증했다는 사실은 다르다. 관찰/측정 한계, 반증·철회·두 가지 실제 개량 비교 및 지식 소실/재발견을 기존 R1~R4와 잇는다.
