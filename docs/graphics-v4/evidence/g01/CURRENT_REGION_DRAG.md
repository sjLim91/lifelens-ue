# G01: 지역 지도 한 손가락·마우스 드래그

실제 지역 지도 지면을 누른 채 고정된 궤적으로 옮겨, 처음 눌렀던 실제 그리기 면의 월드 좌표가 마지막 손가락 또는 커서 위치에서 읽히는지 확인했습니다. Chromium이 전달한 신뢰된 포인터 입력입니다. 공개 Core 시드 2를 같은 저장에서 복원하고 360×800, 915×412, 1440×900의 두 지점을 각각 비교했습니다. 각 방식에 한 손가락 6번, 마우스 6번으로 총 24회입니다. 모바일 실기기에서 직접 측정한 결과는 아닙니다.

| 입력 | 기존 동작 | 화면 이동량 후보 | 해석 |
|---|---:|---:|---|
| 한 손가락 | 0/6 | 6/6 | 입력 누락 없이 시행했고, 후보의 최대 월드 오차는 1.43×10⁻¹⁴ 미만입니다. |
| 마우스, 이동을 끝까지 전달한 경우 | 0/4 | 3/3 | 후보는 측정한 세 곳에서 일치했습니다. 비교 표본이 작고 제외 건수가 달라 성공률을 일반화하지 않습니다. |
| 마우스, 버튼을 놓기 전 캡처가 끊긴 시행 | 2/6 | 3/6 | 카메라 보정 전에 앱이 이동을 더 이상 처리하지 않았습니다. |

분자 기준은 처음 잡은 지면을 마지막 포인터 위치에서도 한 Core 격자 칸 이내로 읽는 데 성공한 횟수입니다. 후보는 이동 전후의 지면을 매 순간 다르게 읽지 않고, 직교 화면상 포인터가 움직인 거리만 카메라 이동량으로 바꿨습니다. 그리기·Core 입력·저장·기본 모드는 변경하지 않았습니다.

마우스의 입력 중단은 브라우저 기록에서 `gotpointercapture → lostpointercapture → pointermove` 순서였고 두 방식 모두에서 나타났습니다. 아직 실제 사용자 입력이나 다른 브라우저에서 같은 조건이 재현된다고 단정하지 않습니다. 한 손가락 시험은 후보를 먼저 실행한 경우와 나중에 실행한 경우를 모두 포함했습니다. [확대의 지형 분할 전환](CURRENT_REGION_DENSITY_CHANGE.md)은 이 시험과 별개입니다.

## 재현

[첫 확대](CURRENT_REGION_TRUSTED_ZOOM.md)의 준비 및 저장 생성에 이어 [가장자리 검사](CURRENT_REGION_ZOOM_LIMITS.md)의 `region-stress-prepare.py`를 같은 바깥 작업 폴더에서 한 번 실행합니다. 아래는 **임시** 체크아웃입니다.

```sh
CHROME_BIN=/path/to/chromium bash region-density-launch.sh
(cd repo && patch -p1 < ../region-pan-trace-diagnostic.patch)
CHROME_BIN=/path/to/chromium bash region-pan-launch.sh region-pan-mouse.mjs
CHROME_BIN=/path/to/chromium bash region-pan-launch.sh region-pan-touch.mjs
node region-motion-metrics.mjs
```

[좌표·입력 기록](region-motion-metrics.json). 동일 브라우저 환경이라도 마우스 캡처 시점은 달라질 수 있으므로, 재현 자료는 입력 중단과 실제 이동 위치를 따로 기록합니다.
