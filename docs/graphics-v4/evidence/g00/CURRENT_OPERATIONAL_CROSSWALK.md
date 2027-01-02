# G00 최초 감사 목록과 현행 운영 근거 대조

현행 기준: `a3502819c680de9f8f0943a709bcf232dc860073`. [현행 파일별 운영 근거표](G00_CURRENT_OPERATIONAL_CROSSWALK.csv)는 기존 [705행 감사 목록](../../AUDIT_INVENTORY.csv)을 덮어쓰거나 그 시점의 결과를 최신 결과처럼 표시하지 않습니다.

| 범위 | 파일 | 처리 |
|---|---:|---|
| 최초 감사 목록과 바이트가 같은 파일 | 666 | 동일 Git 파일 지문을 확인하고 최초 기록을 보존 |
| 최초 감사 목록에서 바뀐 파일 | 39 | 역할, 위험, 현재 확인 범위, 남은 확인을 다시 연결 |
| 최초 감사 목록 파일 중 빠진 경로 | 0 | 기준 705행의 모든 경로가 현행에 존재 |
| 확인한 운영·검사 경로 중 최초 목록 밖 | 52 | 현재 기준표에 별도 등록 |
| 현재 그래픽 문서 폴더 중 최초 목록 밖 | 411 | 문서·스크린샷·로그·실험 파일로 별도 관리 |

- 비교한 운영 범위는 웹 소스·공개 자산·웹 검사·웹 스크립트, Tools, GitHub Actions 정의입니다. 목록 밖 52개는 Actions 2개, 도구 1개, 이미지 42개, 렌더러 5개, 검사 2개입니다. 목록 밖이라는 사실이 반드시 기준 이후 새로 추가됐거나 제품에서 실행된다는 뜻은 아닙니다. 그래픽 문서 411개는 제품 코드 분모에 섞지 않았습니다.
- 91개 운영 파일은 현행 Git 바이트를 읽어 해당 Git 지문과 맞췄고 링크한 근거 파일이 같은 기록에 있는지 확인했습니다. 이미지 42개는 기존 치수·투명도 기록의 실제 SHA-256과 모두 일치했고, 주민 그림 36개는 최근 브라우저 선택 기록의 SHA-256과도 일치했습니다. 이는 제작 출처·새 사용권의 확인은 아닙니다. 권리가 확인되지 않은 자료는 새 V4 사용 후보로 넘기지 않습니다.
- 기존 정적 진입 기록과 현행 경로를 비교했습니다. 예를 들어 `field-surface-mesh.mjs`는 웹 제품이나 웹 검사·Tools·CI에서 문자 참조가 없지만, [G01 비교 코드](../g01/compare.mjs)에서 실제로 가져옵니다. 제품 지형 경로로 세지 않고 실험용 파일로 보존합니다. `core-types.ts`도 실행 경로가 아니라 타입 계약입니다.
- CSV의 “확인한 범위”는 링크된 실제 검사에서 확인된 조건 또는 소스에서 확인된 분류입니다. 나머지 분기, 사용권, UI의 모든 겹침, 각 종의 자연 발생 동작을 확인했다고 주장하지 않습니다. 666개 동일 파일도 처음의 결과를 보존한다는 뜻이며, 이번에 모든 시험을 다시 실행했다는 뜻은 아닙니다. 남은 G00 인수는 [체크표](../../G00_ACCEPTANCE_GAPS.md)를 따릅니다.

[대조 재현 스크립트](audit-operational-crosswalk.py)는 임시 작업 폴더의 `repo/`에 해당 Git 커밋이 읽히고 `results/g00-baseline.csv`에 최초 CSV가 있을 때 실행합니다. 제품 파일은 변경하지 않습니다.


### 2026-12-28 · K03 정정: 현재 창고 외피와 호랑이 시트

위 CSV는 당시 기준 파일의 지문과 판단을 보존한다. 아래는 실제 로더·납품 기록을 다시 확인한 보완이며, 다른 미확인 이미지의 재사용을 허가하지 않는다.

- **창고**: `FieldAssetAtlas`의 `store` 키는 `storage-shell-authored.webp`를 요청하고 실패 시 같은 이름의 SVG를 읽는다. 기존 `store.webp/.svg`는 보존되지만 이 분기의 실제 요청은 아니다. [직접 저작 영수증·래스터화 명령](storage-shell-authored.md)의 원본 SVG SHA-256 `fa3b5c19774b9b1d0f823075d8aa7417bf09a7b1b8e7b0599bc5a21f8c2de9b3`에서 다시 만든 512×512 WebP의 SHA-256 `70fc2640e39a546eac5673a6f1814b2de3ecd6d361f65355356d4bbee718b10e` 및 모든 RGBA 픽셀이 배포 원본과 동일했다. 정적 패키지 검사도 기존 파일과 실제 로딩·대체 경로를 모두 검사한다.
- **호랑이**: 현장 시트 `wildlife-tiger.webp`(640×2240, SHA-256 `918f072d99e99f3bef7f217dc2ee9dea26b107f0fa5973342707484cd45794d4`)의 [도입 #1075](https://github.com/sjLim91/lifelens-ue/pull/1075)는 원본 리그, 8방향 시트 제작기, 표시 코드와 저작자 표기를 함께 기록한다. [제품 크레디트](../../../../web/public/vendor/wildlife/CREDITS.md)는 Amil의 *Running Tiger*, Unity(shehab house)의 *tiger walk v02*, 두 원본 링크·CC BY 4.0·변환 내역 및 현장 시트 파생관계를 명시한다. 현재 해시의 기존 표시 자료에 대한 출처 확인이다. 크레디트를 빼거나 다른 호랑이 그림까지 이 조건을 확장할 수 없으며, 시각 품질·실기기 인수와는 별개다.

### 2027-01-01 · K03 분류표 동기화: 창고 외피·호랑이와 미등재 현장 자산 20개

2026-12-28 정정에서 확인한 창고 외피와 호랑이 시트의 출처를 파일별 표에 반영하고, G00 세 표 어디에도 행이 없던 현장 자산 22개(창고 외피 2 + 아래 20개)를 분류표에 올렸다. 기존 행의 지문·판단과 날짜가 붙은 이전 기록(최초 45개, 2026-12-03의 42개·91행)은 그 시점 기준으로 보존한다.

- [CURRENT_FIELD_ASSET_DELTA.csv](CURRENT_FIELD_ASSET_DELTA.csv): 42 → 64행. `wildlife-tiger.webp`의 `evidence_scope`를 12/28 출처 확인으로 바꾸고, 미등재 22개 행을 추가했다. [AUDIT_INVENTORY.csv](../../AUDIT_INVENTORY.csv) 기준선 45개와 합쳐 현행 `web/public/field` 109개가 모두 표에 올라온다(45 + 64).
- [G00_CURRENT_OPERATIONAL_CROSSWALK.csv](G00_CURRENT_OPERATIONAL_CROSSWALK.csv): 91 → 113행. 같은 22개 행을 추가하고 `wildlife-tiger.webp` 행의 확인 범위·위험·판정·남은 범위를 12/28 정정과 맞췄다.
- 두 표의 갱신은 기존 배포를 유지하는 분류이며 새 V4 재사용 허가나 시각·실기기 인수가 아니다. 권리가 확인되지 않은 자료를 새 V4 재사용 후보로 넘기지 않는다.

**창고 외피 `storage-shell-authored.svg` / `.webp`** — LifeLens용으로 직접 그린 독립 SVG와 무손실 WebP이며 외부 이미지·생성 서비스·제3자 자산·별도 라이선스 의존성이 없다([직접 저작 영수증](storage-shell-authored.md):3-13). SVG는 `viewBox="17 15 244 207"` 244×207, 35,305 B, SHA-256 `fa3b5c19774b9b1d0f823075d8aa7417bf09a7b1b8e7b0599bc5a21f8c2de9b3`; WebP는 512×512, 46,546 B, SHA-256 `70fc2640e39a546eac5673a6f1814b2de3ecd6d361f65355356d4bbee718b10e`로 12/28 재현과 같다. `FieldAssetAtlas`의 `store` 별칭이 먼저 이 WebP를 요청하고 실패하면 같은 이름의 SVG를 읽는다. 기존 `store.svg`/`.webp`(기준선 45개)는 보존한다.

**호랑이 `wildlife-tiger.webp`** — 12/28 정정과 같은 내용이다. Amil의 *Running Tiger*, Unity(shehab house)의 *tiger walk v02*, 두 CC BY 4.0 원본(AI2 Objaverse, ODC-By 1.0 재배포)이며 현장 시트는 같은 리그의 직교 렌더다([CREDITS.md](../../../../web/public/vendor/wildlife/CREDITS.md):3-11,29). 현재 해시의 기존 표시 자료에 대한 출처 확인이며 새 V4 재사용·시각 품질·실기기 인수와는 별개다.

**미등재였던 현장 자산 20개** — 해시·치수·로더 연결과 도입 PR에 기록된 제작 경로만 정리했다. 전체 SHA-256과 투명 경계는 [CURRENT_FIELD_ASSET_DELTA.csv](CURRENT_FIELD_ASSET_DELTA.csv)에 있다.

| 파일 (치수) | 도입 PR | 기록된 제작 경로·출처 | 판정 |
|---|---|---|---|
| `dwell-early.webp`, `dwell-settler.webp`, `dwell-agrarian.webp`, `dwell-copper.webp`, `dwell-bronze.webp`, `dwell-hearth.webp`, `dwell-land.webp` (768×768, 7개) | [#1546](https://github.com/sjLim91/lifelens-ue/pull/1546) | PR 본문: 이번 작업에서 OpenAI 이미지 생성으로 제작한 투명 원화 28점을 768×768 WebP 7장으로 묶음 | 제작 경로 기록 있음·재사용 권리 판단 별도 |
| `dwell-upgrade.webp` (768×768) | [#1550](https://github.com/sjLim91/lifelens-ue/pull/1550) | PR 기록: 이번 작업의 OpenAI 이미지 생성 원화 | 제작 경로 기록 있음·재사용 권리 판단 별도 |
| `dwell-land-crop-young.png`, `dwell-land-crop-sprout.png`, `dwell-land-crop-developing.png` (337×253, 3개) | [#1816](https://github.com/sjLim91/lifelens-ue/pull/1816) | `dwell-land.webp`(SHA-256 `c9153bce…`, #1546 LifeLens 원화)에서 미리 생성한 native PNG 3장. `Tools/report_asset_health.py` 고정값과 일치 | 같은 원화의 파생·재사용 권리 판단 별도 |
| `meadow-plants.webp` (756×756) | [#1541](https://github.com/sjLim91/lifelens-ue/pull/1541) | PR 본문: OpenAI 이미지 생성으로 만든 투명 원화 9종을 756×756 WebP 하나로 묶음 | 제작 경로 기록 있음·재사용 권리 판단 별도 |
| `bank-stones.webp` (512×512), `brook.webp` (900×900), `packed-earth.webp` (640×640) | [#1542](https://github.com/sjLim91/lifelens-ue/pull/1542) | PR 본문: OpenAI 이미지 생성으로 제작한 물길 3종·수변석 4종·마당 2종 원화 | 제작 경로 기록 있음·재사용 권리 판단 별도 |
| `open-sea.webp` (768×768), `ponds.webp` (1024×1024) | [#1543](https://github.com/sjLim91/lifelens-ue/pull/1543) | 기록: 이번 작업의 OpenAI 이미지 생성 호수 2종·습지·샘 원화와 바다 타일 | 제작 경로 기록 있음·재사용 권리 판단 별도 |
| `furnace-off.svg` (230×200), `furnace-off.webp` (470×426) | [#1481](https://github.com/sjLim91/lifelens-ue/pull/1481) | 기존 `furnace.webp`(SHA-256 `0ca5dc66…`, #1060)를 원본 치수로 재사용하고 조리구 내부에만 중립 음영을 적용(SVG `desc`) | 원본 `furnace.webp`는 G00에서 출처 미확인·재사용 보류 |
| `v4-dry-floor-pigment.webp` (640×640) | [#1687](https://github.com/sjLim91/lifelens-ue/pull/1687) | 프로젝트 직접 저작 절차 생성(`Tools/assets/paint_field_dry_pigment.py`). [asset-origin-decisions.json](coverage/asset-origin-decisions.json)에 V4 지면 전용으로 기록 | V4 지면 전용·레거시 `meadow-floor.webp`는 별도 |
