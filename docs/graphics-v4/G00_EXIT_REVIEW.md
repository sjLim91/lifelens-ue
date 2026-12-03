# G00 기준 감사 판정과 G01 시작점

**판정: G00 기술 기준선 검증 완료(VERIFIED). G01 좌표·카메라·렌더러 비교를 시작합니다.** 이는 기준 파일과 현재 제품을 반복 검증할 수 있게 되었다는 뜻입니다. 그래픽 전면 교체나 미적 승인, 새 렌더러의 기본값 변경, 이후 개발 단계의 통합 허가는 아닙니다.

| [마스터플랜의 G00 요구](MASTER_PLAN.md#3-마일스톤과-작업-순서) | 확보한 근거와 기준선 판정 |
|---|---|
| 현재 파일·경로·위험·처리 결정 | [기준 705개](AUDIT_INVENTORY.csv) 중 지문 동일 666개, 변경 39개, 미확인 누락 0개. [현행 91개 대조표](evidence/g00/CURRENT_OPERATIONAL_CROSSWALK.md)에 변경 39개와 최초 목록 밖 운영·검사 52개의 연결·검사 범위·위험을 기록했습니다. 제품에 연결되지 않고 G01 비교에서만 쓰는 모듈은 분리했습니다. |
| 자산 치수·투명도·기준점·출처 | [기준 메타데이터](evidence/g00/asset-metadata.jsonl), [주민 행동 그림](evidence/g00/CURRENT_RESIDENT_RIG_ATLAS.md), [동물 외곽과 기준점](evidence/g00/CURRENT_FIELD_WILDLIFE_ANCHORS.md), [3D 15개 상세도](evidence/g00/CURRENT_WILDLIFE_LOD_AUDIT.md)를 기준으로 삼습니다. 제작권 증빙 없는 기존 현장 그림 45개는 **새 V4 재사용에서 제외**합니다. 신규 파생 이미지도 쓰임새 확인과 신규 사용권을 구분합니다. 모든 자세의 발·침대 접촉을 보증하지 않습니다. |
| 실제 Core 기준 화면과 사각 물 그리기 경로 | [고정 시드·화면, 사각 경계 재현](BASELINE_2026-11-26.md)에서 Canvas 위치를 실제 직선과 대조했습니다. [현재 가느다란 파란 개울](evidence/g00/CURRENT_STREAM_STRIP_TRACE.md)은 별도의 실제 물길 좌표와 일치합니다. 두 현상을 합치지 않습니다. 이전 참고 화면과의 [정성 비교](evidence/g00/CURRENT_VISUAL_REFERENCE_REVIEW.md)가 최초 첨부의 권리나 미적 승인으로 이어지지는 않습니다. |
| 카메라·선택·크기·모드 | [지형 비교](evidence/g02/acceptance/README.md) 및 [네 화면 주요 조작](evidence/g00/CURRENT_FOUR_SCREEN_OBSERVER_CONTROLS.md)을 보존했습니다. 전체 타깃·입력 기기·제스처에 대한 제품 인수는 아닙니다. |
| 10분 이상 계측 | [기본 제품의 실제 다시 그리기 약 11.98회/초](evidence/g00/CURRENT_BROWSER_2026-12-03.md)를 기준값으로 보존했습니다. 소프트웨어 Chrome의 별도 후보는 [두 시드 각 605초](https://github.com/sjLim91/lifelens-ue/actions/runs/47061505049)에서 실제 41.90·41.81회/초, p95 25.1ms를 확인했습니다. 최장 424.1ms 지연이 남습니다. 후보·실기기·제품 기본값은 서로 다른 검증 대상으로 남깁니다. |
| Core 읽기·저장·복구 | [앱 안 반복 전환](evidence/g00/CURRENT_REPEAT_MODE_RESIZE.md)에서 같은 월드, 최신 확정 저장 및 단일 쓰기 탭을 확인했습니다. [직접 이동·새로고침·뒤로 가기](evidence/g00/CURRENT_DIRECT_BROWSER_CHECKPOINT.md)는 마지막 확정 저장으로 돌아가며 이 동작을 고친 것으로 보지 않습니다. 기존 Core 의미와 저장 형식을 유지합니다. |

## 다음 단계에서 바꾸지 않는 것

G01에서 선택할 대상은 **좌표와 표시 방식**입니다. Core·AI·월드의 기존 값은 그대로이며, 미확인 출처 자산의 새 재사용·기본 렌더러 교체·G02 이후 통합은 이 판정의 대상이 아닙니다. 배포 시점의 실기기·최악 지연·직접 저장 복구와 실제 시각 인수는 [기존 확인 목록](G00_ACCEPTANCE_GAPS.md)에 남깁니다. 기준 감사를 끝내기 위해 제품의 미해결 동작을 통과로 바꾸지 않았습니다.

[첫 G01 좌표 검증](evidence/g01/CURRENT_COORDINATE_COMPARISON.md)은 동일 Core 높이와 좌표를 가까운 현장, 지역 지도, 3D의 알려진 수평면에 각각 넣어 화면과 역방향 계산을 비교합니다.
