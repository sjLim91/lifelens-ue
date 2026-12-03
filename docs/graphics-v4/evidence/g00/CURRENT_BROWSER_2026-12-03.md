# G00 현장 10분 측정과 WebGL 장애 후 저장 검증, 2026-12-03

[실행과 보존 로그](https://github.com/sjLim91/lifelens-ue/actions/runs/47030115428) · [브라우저 캡처·JSON·실행 환경](https://github.com/sjLim91/lifelens-ue/actions/runs/47030115428/artifacts/15684176864)(Actions 보존 30일). [#1082](https://github.com/sjLim91/lifelens-ue/pull/1082)에서 검사 도구를 추가했습니다. 아래는 이 실행에서 얻은 값입니다. 앞서 측정값을 회수하지 못한 로컬 실행의 결과가 아닙니다.

- 검사한 PR 커밋: `52f1b2df708ab67fb476e2fc33f4840bd22a0e41`. 검사 도구 병합 커밋은 `9b6285e0324bf70b9467ac49465e9484c891b3cc`이며 제품 렌더러나 Core는 바꾸지 않았습니다.
- 환경: Ubuntu GitHub Actions, Chrome 158.0.8127.88 소프트웨어 렌더링. 배포 Core `bd272a4021204c6e47f418e84a9fd26f5c252342`의 JS와 WASM은 공개 SHA-256 목록과 일치했습니다.
- 실제 Core 시드 2와 초기 주민 4명. Core가 만든 게임 분 480의 저장본을 수정 없이 복원했습니다. 브라우저 화면 412×915, 게임 속도 1배, 실효 카메라 줌 약 1.42에서 게임 분 484~7745를 측정했습니다. 휴대폰 실기기나 최대 줌의 성능을 보장하는 결과가 아닙니다.

| 항목 | 결과 |
|---|---:|
| 측정 시간 | 605.12초 |
| 평균 `requestAnimationFrame` 호출 | 초당 54.82회 |
| 평균 실제 Canvas 다시 그리기 | 초당 11.98회 |
| 프레임 간격 p95 | 33.3ms |
| Canvas 그리기 p95 | 34.2ms |
| 보이는 삼각형·텍스처 캐시 | 표본 41개 모두 삼각형 185개, 텍스처 55개 |
| JavaScript 힙 표본 | 18.75~55.36MB, 마지막 43.60MB |
| 지형 선택 검사 | 근거리 23곳, 원거리 437곳 |
| 원거리 공유 경계 최대 어긋남 | 0픽셀 |
| 브라우저 예외 | 0건 |

이 장면에서 제안한 호출·간격 기준(초당 30회 대리 지표, p95 50ms 이하)은 충족했습니다. 실제 다시 그리기와는 다른 수치이며, 어느 쪽도 초당 55화면을 그렸다는 뜻은 아닙니다. JavaScript 힙 표본은 브라우저 전체의 점유 메모리나 GPU 메모리가 아닙니다. 다른 화면 크기, 반복 크기 변경·방문 기록 이동, 실기기는 이 결과로 검증하지 않았습니다.

## 별도 검사: WebGL 장애와 저장

다른 Chrome 프로필의 실제 Core 3D 관찰 화면에서 검사 확장 기능으로 WebGL 상태를 강제로 잃게 했습니다. 같은 시드로 2D가 복구됐고 관찰 내내 단일 쓰기 탭을 유지했습니다. 주기적으로 확정된 저장 시점은 480 → 654 → 834 → 1014로 진행했습니다. 이번에는 저장 오류 배너와 처리되지 않은 브라우저 예외가 없었습니다.

안전 모드 주소로 **브라우저에서 직접 이동**하니 게임 분 1032에서 마지막으로 확정된 1014로 복원되어 **게임 시간 18분**이 돌아갔습니다. 저장을 기다리는 현장↔지역 버튼을 누른 경로와는 다릅니다. 이전에 간헐적으로 발생한 저장 오류가 해결됐다는 증거도 아닙니다.

다음은 앱 내부 이동과 새로고침·방문 기록 이동을 분리해 캐시, 최신 저장 시점, 쓰기 권한 인계를 확인하는 것입니다. 자료 수집 절차가 성공했다는 이유로 G00을 완료하지 않습니다.

## 원자료 요약

```json
{
  "performance": {
    "viewport": {
      "width": 412,
      "height": 915
    },
    "seed": "2",
    "durationMs": 605123.6,
    "zoom": 1.4232018011541239,
    "callbackHz": 54.82185788159642,
    "canvasDrawHz": 11.981023381008443,
    "frameIntervalP95": 33.30000000000109,
    "drawP95": 34.199999999953434,
    "firstMinute": 484,
    "lastMinute": 7745,
    "geometryProbes": 23,
    "wideGeometryProbes": 437,
    "maxWideSeamPixels": 0,
    "proposedCadenceTargetsMet": true,
    "samples": 41,
    "first": {
      "elapsedMs": 15102,
      "minute": 661,
      "triangles": 185,
      "maps": {
        "textures": 55
      },
      "jsHeapBytes": 55362929,
      "frameCount": 691,
      "drawCount": 179
    },
    "last": {
      "elapsedMs": 605091.2000000001,
      "minute": 7741,
      "triangles": 185,
      "maps": {
        "textures": 55
      },
      "jsHeapBytes": 43599155,
      "frameCount": 33173,
      "drawCount": 7249
    }
  },
  "webgl": {
    "rows": [
      {
        "phase": "three-before-loss",
        "seed": "10007228052658476317",
        "liveMinute": 557,
        "savedMinute": 480,
        "storageFailures": [],
        "oneWriter": true
      },
      {
        "phase": "two-after-loss",
        "seed": "10007228052658476317",
        "liveMinute": 630,
        "savedMinute": 480,
        "storageFailures": [],
        "oneWriter": true
      },
      {
        "phase": "two-checkpoint-1",
        "seed": "10007228052658476317",
        "liveMinute": 768,
        "savedMinute": 654,
        "storageFailures": [],
        "oneWriter": true
      },
      {
        "phase": "two-checkpoint-2",
        "seed": "10007228052658476317",
        "liveMinute": 900,
        "savedMinute": 834,
        "storageFailures": [],
        "oneWriter": true
      },
      {
        "phase": "two-checkpoint-3",
        "seed": "10007228052658476317",
        "liveMinute": 1032,
        "savedMinute": 1014,
        "storageFailures": [],
        "oneWriter": true
      },
      {
        "phase": "safe-reload",
        "seed": "10007228052658476317",
        "liveMinute": 1014,
        "savedMinute": 1014,
        "storageFailures": [],
        "oneWriter": true
      }
    ],
    "errors": []
  }
}
```
