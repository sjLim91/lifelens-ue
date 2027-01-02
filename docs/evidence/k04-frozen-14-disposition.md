# K04 · 동결 14 PR 최신 처분표

동결 14개 PR(병합 3 · 미병합 종료 6 · 열린 draft 5)을 최신 main과 다시 대조한 처분 기록이다. 제품 코드·저장·정책·배포 설정은 변경하지 않았고, 어떤 PR도 새로 병합하거나 닫지 않았다.

- **감사 기준 main**: [`78699461b0f946e6271cc4d5a6c19d02108c8fb3`](https://github.com/sjLim91/lifelens-ue/commit/78699461b0f946e6271cc4d5a6c19d02108c8fb3) (#1823 병합, 2027-01-01 18:24:09 KST)
- **감사 중 main 이동**: 18:33 KST #1824(문서 전용, `docs/AUTONOMOUS_ARTIFICIAL_LIFE_PROGRESS.md`·`tasks/WORK_STATE.md`만 변경)로 main이 [`13a041a18e9a5bcbb24a8149c8416959f77d07bf`](https://github.com/sjLim91/lifelens-ue/commit/13a041a18e9a5bcbb24a8149c8416959f77d07bf)로, 이어서 #1795(제품 E09 통합)로 [`b699eb511c47b6b0b73d66b527df774af7f86bec`](https://github.com/sjLim91/lifelens-ue/commit/b699eb511c47b6b0b73d66b527df774af7f86bec)로 이동했다. 두 main에서 다시 대조해 파일 blob 수치(동일 4·변경 37·없음 462)와 merge-tree 결과(#1225만 clean)가 같음을 확인했다.
- **감사 시각**: 2027-01-01 18:29–18:36 KST (Asia/Seoul)
- **승인 범위**: [LifeLens_rearchitecture_2026-12-10_final_review.md K04](../rearchitecture/LifeLens_rearchitecture_2026-12-10_final_review.md#L676) — "최신 head/diff/CI·현재 중복/충돌·보류, 2개 로컬 변경 및 접근 불가 원본 별도; 강제 병합 금지"
- **이전 기록**: [12/20~21 처분](https://github.com/sjLim91/lifelens-ue/issues/1179#issuecomment-7884963323) · [12/25 정확 원격 감사](https://github.com/sjLim91/lifelens-ue/issues/1179#issuecomment-8054988255) · 장부 K04 행

## 확인 방법

- PR 상태·head SHA·base·타임스탬프는 GitHub REST `GET /repos/sjLim91/lifelens-ue/pulls/{n}`, 변경 파일 목록은 `GET .../pulls/{n}/files`(전체 페이지)에서 읽었다.
- 각 PR head는 `git fetch origin pull/{n}/head`로 Git 객체를 받아 `git ls-tree -r` 트리로 현재 main(`78699461`)과 **파일별 blob OID만** 비교했다. 모든 경로의 blob이 그대로면 `동일`, main에 같은 경로가 있지만 blob이 다르면 `변경`, main에 경로가 없으면 `없음`이다. blob 동일·다름은 기능 동등·누락의 증거로 쓰지 않았다.
- 현행 main과의 통합 가능성은 `git merge-tree --write-tree 78699461 <head>`의 충돌 여부로 확인했다(GitHub의 `mergeable`은 PR의 base 기준이며 #1147~1150은 스택 base다).
- CI는 PR head 커밋의 `GET .../commits/{sha}/check-runs` 결과다. 이 14건은 2026-12-03~12-13에 만들어져 당시 이름의 검사(`core-tests`, `web`, `scope`, `structural-preflight`, `inventory`, `wasm`, `real-field-browser` 등)를 받았고, 현재 PR에 붙는 `LifeLens Ledger Admission` / `LifeLens Preflight` / `LifeLens Source Health Report` 세트와 같지 않다. 마지막 실행 결과만 기록했고 새 CI 실행은 하지 않았다.
- 14개 PR의 `updated_at`은 모두 2026-12-21 이전이다. 12/25 감사 이후 PR 상태·head·변경 파일 목록의 변동은 없었다.
- 14개 PR head의 원격 branch는 모두 남아 있고 `heads/{branch}`가 PR head SHA와 같다.

## 요약

- 14개 PR의 변경 파일 항목 합계 503개(PR별 합, 중복 경로 포함): 현재 main과 **동일 4 · 변경 37 · 경로 없음 462**. 12/25 기록(동일 4, absent 462)과 같은 수치다.
- 처분: **병합 완료 3**(#1258, #1304, #1320) · **대체됨 3**(#967, #1025, #1225) · **종료 검토 3**(#1064, #1146, #1316) · **유지 5**(#1145, #1147, #1148, #1149, #1150).
- 현행 main 기준 merge-tree: #1225만 clean(이미 대체 완료라 병합 불필요), 나머지 13건은 모두 conflict다. 열린 draft 5건은 전부 conflict이므로 현행 main에 그대로 통합할 수 없다.
- 처분의 뜻: **병합 완료** = main에 병합 commit이 조상으로 존재. **대체됨** = PR과 같은 파일·같은 증감의 후속 PR이 main에 이미 병합되어 그 내용이 현행 main에 존재. **종료 검토** = 미병합으로 닫힘, 재적용하지 않고 원본 branch·증거만 보존. **유지** = 열린 draft 원본 보존, 강제 병합 없음.

## 처분표

| PR | 상태 (KST) | head SHA / CI | base | main 대비 blob (동일·변경·없음) | 현행 main merge-tree | 처분 |
|---|---|---|---|---|---|---|
| [#1258](https://github.com/sjLim91/lifelens-ue/pull/1258) | merged 2026-12-10 20:59 | `27fd4aeb00d3` · 6/6 성공 | main | 2 · 0 · 0 | — (병합됨) | **병합 완료** `c913d90f14aa` |
| [#1304](https://github.com/sjLim91/lifelens-ue/pull/1304) | merged 2026-12-11 18:59 | `136268cb78df` · 2/2 성공 | main | 0 · 1 · 0 | — (병합됨) | **병합 완료** `8d5fee63aff2` |
| [#1320](https://github.com/sjLim91/lifelens-ue/pull/1320) | merged 2026-12-13 17:59 | `e9e611efe6cd` · 9/9 성공 | main | 1 · 0 · 0 | — (병합됨) | **병합 완료** `39b72d2f050b` |
| [#967](https://github.com/sjLim91/lifelens-ue/pull/967) | closed 2026-12-21 14:08 | `1bfe1b7cf69a` · 5/5 성공 | main | 0 · 2 · 0 | conflict | **대체됨** (#1010 `1f72d274`) |
| [#1025](https://github.com/sjLim91/lifelens-ue/pull/1025) | closed 2026-12-21 14:04 | `b9f53d5d493b` · 10/10 성공 | main | 1 · 6 · 0 | conflict | **대체됨** (#1026 `e22063bd`) |
| [#1064](https://github.com/sjLim91/lifelens-ue/pull/1064) | closed 2026-12-21 18:50 | `494cc756a809` · 6건 중 5 성공, `core-tests` 실패 | main | 0 · 8 · 1 | conflict | **종료 검토** |
| [#1146](https://github.com/sjLim91/lifelens-ue/pull/1146) | closed 2026-12-21 14:49 | `6cf31d8f27bd` · 2/2 성공 | main | 0 · 2 · 444 | conflict | **종료 검토** |
| [#1225](https://github.com/sjLim91/lifelens-ue/pull/1225) | closed(draft) 2026-12-21 14:07 | `856ef3f6d9a6` · 실행 16건 모두 성공(검사명 11종) | main | 0 · 1 · 0 | clean | **대체됨** (#1339 `c56b222f`) |
| [#1316](https://github.com/sjLim91/lifelens-ue/pull/1316) | closed(draft) 2026-12-21 18:50 | `d29e57b821b6` · 11/11 성공 | main | 0 · 2 · 0 | conflict | **종료 검토** |
| [#1145](https://github.com/sjLim91/lifelens-ue/pull/1145) | open draft, 갱신 2026-12-03 21:20 | `d83359f75721` · 4/4 성공 | main | 0 · 3 · 8 | conflict | **유지** |
| [#1147](https://github.com/sjLim91/lifelens-ue/pull/1147) | open draft, 갱신 2026-12-04 15:38 | `e4ba27abd429` · 실행 0 | `review/g02-opt-in-terrain-20261203` | 0 · 5 · 6 | conflict | **유지** |
| [#1148](https://github.com/sjLim91/lifelens-ue/pull/1148) | open draft, 갱신 2026-12-04 23:37 | `1c4ba379a5d4` · 실행 0 | `review/g02-motion-decoration-20261204` | 0 · 2 · 1 | conflict | **유지** |
| [#1149](https://github.com/sjLim91/lifelens-ue/pull/1149) | open draft, 갱신 2026-12-05 00:33 | `afcd2945ac2a` · 실행 0 | `review/g02-motion-decoration-20261204` | 0 · 2 · 1 | conflict | **유지** |
| [#1150](https://github.com/sjLim91/lifelens-ue/pull/1150) | open draft, 갱신 2026-12-05 09:17 | `ac5cb511ea29` · 실행 0 | `graphics-v4/g02-adjacent-read-review-20261205` | 0 · 3 · 1 | conflict | **유지** |

참고: 닫힌 미병합 PR #1225·#1316과 열린 draft #1147~1150은 GitHub API `merge_commit_sha`가 시험 병합 객체이며 main의 조상이 아니다. 병합으로 세지 않았다. 병합 완료 3건만 `merged_at`이 있고 해당 병합 commit이 main 조상임을 확인했다.

## 개별 근거

### 병합 완료 (3)

- **#1258** (`27fd4aeb00d35fc325911bf42878b808bb6bafaa`) — 2026-12-10 20:59 KST 병합, merge commit `c913d90f14aa64a9ac21835c571b07f096f0bc18`(main 조상 확인). 변경 2파일(`AutonomousGoalComposer.h`, `test_resident_sensed_predator_curiosity.cpp`) 모두 현행 main과 blob 동일. head CI 6/6 성공.
- **#1304** (`136268cb78df0e3ba54f2406e5695342509f1b5b`) — 2026-12-11 18:59 KST 병합, merge commit `8d5fee63aff260fff5f464d99d8ce9d959fdbee8`(main 조상 확인). 변경 1파일 `tasks/WORK_STATE.md`는 병합 뒤 계속 갱신되어 현행 main과는 blob이 다르다(정상). head CI 2/2 성공.
- **#1320** (`e9e611efe6cdae476f40679f223deb4913104bac`) — 2026-12-13 17:59 KST 병합, merge commit `39b72d2f050b03302046c6fc3fc78e89b77e5090`(main 조상 확인). 변경 1파일 `.github/workflows/web-runtime-release.yml`이 현행 main과 blob 동일. head CI 9/9 성공.

### 대체됨 (3)

세 건 모두 2026-12-21 14:0x KST에 "고유 미반영 0" 중복 종료된 PR이며, 오늘 main에서 대체 병합 commit의 파일 목록·증감이 PR과 같음을 GitHub API로 다시 확인했다.

- **#967** (`1bfe1b7cf69a98b4f7a6e97476b296bfe5bc31bb`) — 2026-12-21 14:08 KST 미병합 종료. 변경 2파일 모두 현행 main과 blob 다름. 대체: **#1010** merge commit [`1f72d274`](https://github.com/sjLim91/lifelens-ue/commit/1f72d274)(2026-11-12, main 조상) — 같은 2파일, `ResidentAIExistingAffordance.h` +138/−4, `test_resident_ai_tool_prerequisite_chain.cpp` +94로 PR과 동일. 현행 main `ResidentAIExistingAffordance.h` 354행에 `chooseResidentAIKnowledgePrerequisiteStep`이 존재하고, 미완공 화로 작업 연속성 보호 인자가 추가되는 등 이후 보강됐다. head CI 5/5 성공.
- **#1025** (`b9f53d5d493bbaf6d34597eb1f2d52c6d03319be`) — 2026-12-21 14:04 KST 미병합 종료. 7파일 중 `ResidentGatherGoal.h`는 blob 동일, 6파일은 다름. 대체: **#1026** merge commit [`e22063bd`](https://github.com/sjLim91/lifelens-ue/commit/e22063bd)(2026-11-13, main 조상) — 같은 7파일·같은 증감. 현행 main에 `ResidentCognitiveActionLinkExtensionVersion=2`와 `suspendedGather.cognitiveGoal`, CMake `test_al2_survival_cognition_resume` 등록(130행)이 남아 있다. head CI 10/10 성공.
- **#1225** (`856ef3f6d9a6d5718a42df447ad92b7134ff883a`, draft였음) — 2026-12-21 14:07 KST 미병합 종료. 변경 1파일 `Source/LifeLensCore/CMakeLists.txt`는 blob 다름. 대체: **#1339** merge commit [`c56b222f`](https://github.com/sjLim91/lifelens-ue/commit/c56b222f)(2026-12-10, main 조상) — 같은 1파일 +3줄. 현행 main `Source/LifeLensCore/CMakeLists.txt` 377~379행에 `test_gather_prospect_codec`, `test_gather_prospect_geometry`, `test_native_gather_prospect_full_goal` 등록이 각각 한 번씩 있다. 현행 main과 merge-tree clean. head CI 실행 16건 모두 성공.

### 종료 검토 (3)

세 건 모두 미병합으로 닫혀 있고, 대체 병합 commit이 확인되지 않는다. 원본 branch·head·증거를 보존하며 재적용하지 않는다.

- **#1064** (`494cc756a8098d528e859c4ce7289b94c7fb15ba`) — 2026-12-21 18:50 KST 미병합 종료. 9파일 중 8파일은 main과 blob 다름, `web/public/field/water-surface.webp`는 현행 main에 경로 없음. head CI는 6건 중 `core-tests` 1건 실패, 5건 성공(12/25 기록의 "4/5 실패"와 집계 방식 차이는 있으나 실패 사실은 동일). 12/21 처분 사유: 수면 정책·수계 표현·시험이 섞인 구형 혼합안이며 장기 실패. 현행 main에는 기상 보호를 비용으로 반영하는 `sleepCandidateCost`(`SleepEnvironment.h` 77행, 노출 페널티)와 `Simulation.cpp` 2576행 정렬이 다른 형태로 존재하지만, 이 PR의 변경(hunk) 자체는 적용되지 않았다(merge-tree conflict).
- **#1146** (`6cf31d8f27bd503f2b3e4391a5be45a2d382a1c3`) — 2026-12-21 14:49 KST 미병합 종료. 446파일 전부 `docs/` 아래 문서·증거이며 제품·워크플로·저장 설정 파일은 없다. 444파일이 현행 main에 경로 없음(265 `docs/graphics-v4/evidence/g02`, 178 `docs/graphics-v4/evidence/g04`, 1 `docs/graphics-v4/LIFELENS_VISUAL_ACCEPTANCE.md`), 2파일(`docs/graphics-v4/PROGRESS.md`, `docs/graphics-v4/evidence/g02/G02_RIDGE_VALLEY_DISPLAY_STUDY.md`)은 main과 blob 다름. 현행 main에도 `docs/graphics-v4` 트리는 있고 `evidence/g02` 211파일이 남아 있으나 이 PR의 증거 묶음은 병합되지 않았으며, G02 완료 판정 근거로 쓰지 않는다. head CI 2/2 성공.
- **#1316** (`d29e57b821b6e5a1be8b28594eb1bb32ee954c49`, draft였음) — 2026-12-21 18:50 KST 미병합 종료. 2파일(`SimulationClimate.h`, `test_simulation_climate.cpp`) 모두 main과 blob 다름. 현행 main에 이 PR의 `staticMacroFacts` 캐시는 없다. 12/21 처분 사유: 실제 브라우저 성능 이득 미입증(1일 버튼 터치→요약 d30 604.5/585.9→602.6/558.2ms, d559 571.2/583.6→699.5/572.7ms)과 가장 긴 rAF 간격 증가. 이후 기후 계산 경로는 다른 변경 [#1729 `4ced49ff`](https://github.com/sjLim91/lifelens-ue/commit/4ced49ff)(K06 v4 날씨 주기 바이너리 일치)와 `bd901604`(E06, 활성 계절 비용)으로 바뀌었다. head CI 11/11 성공.

### 유지 (5)

열린 G02 검토용 draft 스택이다. 원본을 보존하며 현행 main에 강제 병합하지 않는다.

- **#1145** (`d83359f75721c5a615d2e9fd416f00bcf06ca273`, base `main`) — 11파일 중 3파일 변경·8파일 main에 없음. GitHub `mergeable`은 dirty이며 현행 main과 conflict. head CI 4/4 성공(`web`, `real-field-browser`, `scope`, `structural-preflight`).
- **#1147** (`e4ba27abd42924e013fc6fe746c86642672610c4`, base `review/g02-opt-in-terrain-20261203`) — 11파일 중 5파일 변경·6파일 main에 없음. 실행 0(CI는 main 대상 PR에만 붙음). 현행 main과 conflict.
- **#1148** (`1c4ba379a5d472bb92dec1d1bb46b70ffcd53fcd`, base `review/g02-motion-decoration-20261204`) — 3파일 중 2파일 변경·1파일 main에 없음. 실행 0. 현행 main과 conflict.
- **#1149** (`afcd2945ac2a8ce8660c7d9901aa5dfd1b1d3fc5`, base `review/g02-motion-decoration-20261204`) — 3파일 중 2파일 변경·1파일 main에 없음(`web/src/runtime/field-terrain-rebase.ts`). 실행 0. 현행 main과 conflict.
- **#1150** (`ac5cb511ea29bd4100f91cc6f5aa959aa6d70b90`, base `graphics-v4/g02-adjacent-read-review-20261205`) — 4파일 중 3파일 변경·1파일 main에 없음. 실행 0. 현행 main과 conflict.

#1147~1150은 GitHub에서 clean이어도 각자의 스택 base 기준일 뿐이며, 현행 main 기준으로는 5건 모두 conflict다. 12/25 감사와 같은 판정이다.

## 명명 원격 branch #1298 / #1303 (오늘 재확인)

- **#1298** — 2026-12-09 15:18 KST 병합(`merged=true`). 변경 11파일 중 현행 main과 blob 동일 2(`DependentRest.h`, `SimulationSnapshot.h`), 변경 9, 없음 0. 12/25 기록은 3/동일이었으며 이후 main 변경으로 동일 파일이 하나 줄었다.
- **#1303** — 2026-12-09 16:06 KST 병합(`merged=true`). 변경 2파일 중 동일 0, 변경 2, 없음 0(12/25와 동일).
- 두 건 모두 이미 병합되어 처분 대상이 아니며 원본 branch는 수정·삭제하지 않았다.

## 접근할 수 없는 원본 (변경 없음)

- 동결 당시의 미커밋 로컬 사본 2건은 이 감사 환경에서 접근할 수 없다. 12/25 기록의 "미커밋 원본 사본 바이트 미확인" 제한을 그대로 두며, 바이트 동일성을 추정하지 않았다. 원본을 수정·재적용·삭제하지 않았다.

## 판정 범위와 한계

- 이 문서는 K04의 "최신 head/diff/CI·현재 중복/충돌·보류" 처분표다. 제품 동작·저장·정책·성능·배포를 검증하거나 변경한 기록이 아니다.
- blob 동일·다름만으로 기능의 동등·누락을 판정하지 않았다. "대체됨"은 병합된 대체 commit의 파일 목록·증감이 PR과 같음을 확인한 세 건(#967→#1010, #1025→#1026, #1225→#1339)에만 붙였다.
- CI는 각 PR head에 기록된 마지막 결과이며, 새 기준 main에서 재실행한 결과가 아니다.
- 위 미확인 로컬 원본이 남아 있으므로 **K04 전체 인수는 선언하지 않는다**.

## 부록 — 파일별 main blob 대조 (503항목 중 57항목, #1146 제외)

### #1258
- 동일: `Source/LifeLensCore/include/lifelens/AutonomousGoalComposer.h`, `Source/LifeLensCore/tests/test_resident_sensed_predator_curiosity.cpp`

### #1304
- 변경: `tasks/WORK_STATE.md`

### #1320
- 동일: `.github/workflows/web-runtime-release.yml`

### #967
- 변경: `Source/LifeLensCore/include/lifelens/ResidentAIExistingAffordance.h`, `Source/LifeLensCore/tests/test_resident_ai_tool_prerequisite_chain.cpp`

### #1025
- 동일: `Source/LifeLensCore/include/lifelens/ResidentGatherGoal.h`
- 변경: `Source/LifeLensCore/CMakeLists.txt`, `Source/LifeLensCore/include/lifelens/ResidentCognitiveActionLinkSnapshotCodec.h`, `Source/LifeLensCore/src/Simulation.cpp`, `Source/LifeLensCore/src/SimulationSnapshot.cpp`, `Source/LifeLensCore/src/SimulationSnapshotCodec.cpp`, `Source/LifeLensCore/tests/test_al2_survival_cognition_resume.cpp`

### #1064
- 변경: `Source/LifeLensCore/src/Simulation.cpp`, `Source/LifeLensCore/tests/test_al1_natural_failure_memory_ablation.cpp`, `Source/LifeLensCore/tests/test_sleep_environment.cpp`, `web/src/render/field-observer-renderer.ts`, `web/src/render/field-river-presentation.ts`, `web/src/render/field-terrain-compositor.ts`, `web/tests/presentation/field-f2e-clarity-checks.mjs`, `web/tests/presentation/field-resident-f2b-checks.mjs`
- 없음: `web/public/field/water-surface.webp`

### #1225
- 변경: `Source/LifeLensCore/CMakeLists.txt`

### #1316
- 변경: `Source/LifeLensCore/include/lifelens/SimulationClimate.h`, `Source/LifeLensCore/tests/test_simulation_climate.cpp`

### #1145
- 변경: `web/src/render/field-observer-renderer.ts`, `web/src/render/field-terrain-compositor.ts`, `web/tests/presentation/run.mjs`
- 없음: `docs/graphics-v4/evidence/g02/G02_OPT_IN_SOURCE_REVIEW.md`, `docs/graphics-v4/evidence/g02/g02-review-source-parity-results.json`, `docs/graphics-v4/evidence/g02/g02-review-source-parity.mjs`, `docs/graphics-v4/evidence/g02/g02-review-source-test-probe.py`, `web/src/render/field-g02-preview.ts`, `web/src/render/field-g02-raster.worker.ts`, `web/src/render/field-g02-worker-queue.ts`, `web/tests/presentation/g02-opt-in-flags.mjs`

### #1147
- 변경: `web/src/observer-engine.ts`, `web/src/render/field-asset-atlas.ts`, `web/src/render/field-observer-renderer.ts`, `web/src/render/field-resident-presentation.ts`, `web/src/render/field-terrain-compositor.ts`
- 없음: `web/src/render/field-facility-fallback.ts`, `web/src/render/field-g02-edge-underlay.ts`, `web/src/render/field-g02-preview.ts`, `web/src/render/field-ground-pigment.ts`, `web/src/render/field-scenery-contact.ts`, `web/tests/presentation/g02-opt-in-flags.mjs`

### #1148
- 변경: `web/src/render/field-observer-renderer.ts`, `web/src/render/field-terrain-compositor.ts`
- 없음: `web/src/render/field-g02-preview.ts`

### #1149
- 변경: `web/src/observer-engine.ts`, `web/src/runtime/world-session.ts`
- 없음: `web/src/runtime/field-terrain-rebase.ts`

### #1150
- 변경: `web/src/render/field-asset-atlas.ts`, `web/src/render/field-observer-renderer.ts`, `web/src/render/field-terrain-compositor.ts`
- 없음: `web/src/render/field-g02-preview.ts`

### #1146 (446항목 요약)
- 변경 2: `docs/graphics-v4/PROGRESS.md`, `docs/graphics-v4/evidence/g02/G02_RIDGE_VALLEY_DISPLAY_STUDY.md`
- 없음 444: `docs/graphics-v4/evidence/g02/*` 265, `docs/graphics-v4/evidence/g04/*` 178, `docs/graphics-v4/LIFELENS_VISUAL_ACCEPTANCE.md` 1. 전체 경로 목록은 PR #1146의 변경 파일 목록(GitHub API)에 있다.


## 2027-01-02 15:21 KST 현행 재감사 및 원본 내용 차단 해소 (이전 시점 기록 보존)

기준 main `d9c4056a62c909ee90abf722376d3d7b711059fa`. [독립 재현 증거](https://github.com/sjLim91/lifelens-ue/pull/1827#issuecomment-8300724172) · [총괄 K04 인수](https://github.com/sjLim91/lifelens-ue/issues/1179#issuecomment-8300729453). 14/14 exact head/remote refs·CI와 503 파일 분류 동일(4/37/462), 기존 3 병합·3 대체·3 종료·5 유지 처분 불변. 실제 14 가상 재합성은 3 clean/11 conflict: 미병합 11개 중 #1225만 clean/current tree 동일·10 conflict; 이미 병합된 3개는 #1258/#1320 clean/current tree 동일, #1304 후속 WORK_STATE 충돌. 이전 시점의 요약 '13 conflict'와 구분하며 재병합 근거 없음.

12/10 실제 원본 기록 Library libfile_afadc02806388191ae93163ad52822be(k04.md SHA6f9d49d56539d3a483ae210d598ca3cd00eb1db1b6916cdab78a80dcff348a31)에서 두 그룹 13파일 SHA256 및 두 실제 tracked binary diff를 현재 원격 #1298/#1303의 exact head/merge payload와 대조: 11/11 및 2/2 파일 일치(미추적 헤더2 포함), 2/2 patch 일치, 두 merge 최신 main 조상. 동결 main5/13 및 최신 main2/13 일치, 나머지 후속 수정으로 기능 누락 추정 금지. 원본 물리 작업 트리·별도 복제 위치 미접근은 그대로 기록하되 원본 내용 보존 및 재대조 차단은 해결. 재현 원본 ZIP Library libfile_cb253bcd404c8191a92f369afca01584 SHA256 22a070c7ed4692114532f245a4eda815917a90e6a7f6223115680ed036400391. `python3 reproduce.py <새 격리 출력 경로>`.

K04 승인된 검증 산출 단위 인수, 제품 기능/저장/정책의 다른 ID 또는 G02 검토 draft 병합 승인 아님. 원본 삭제/강제 병합 없음, 검증 전용으로 제품 배포 해당 없음.
