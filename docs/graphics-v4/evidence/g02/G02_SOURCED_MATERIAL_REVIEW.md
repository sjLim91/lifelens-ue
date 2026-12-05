# 실제 잔디·숲 바닥·암반 원본 재질 비교

[실제 골·능선의 Chrome 장면 12쌍 #47370705179](https://github.com/sjLim91/lifelens-ue/actions/runs/47370705179), 검사 SHA `5b204fbd10d4a8d64aa267c90880b1228a30a4a5`. 회전·확대율·지형 높이를 변경하지 않고, 실측 재질의 색과 미세 표면 방향을 실제 Core의 잔디·숲·암반 범주와 경사에 연속적으로 섞었다. 다른 확대 이력에 의존하지 않도록 표본 재질을 고정했다.

- 원본: [Grass Ground, Charlotte Baglioni](https://polyhaven.com/a/grass_ground), [Forest Ground 01, Rob Tuytel](https://polyhaven.com/a/forrest_ground_01), [Aerial Grass Rock, Rob Tuytel](https://polyhaven.com/a/aerial_grass_rock). 제작자 배포 CC0. 1K 색/노멀 여섯 파일의 원본 바이트와 SHA-256은 [재질 영수증](g02-sourced-material-receipt.json)에 기록했다.
- 두 화면 방향과 세 확대의 12쌍에서 Core 지형, 실제 프로필 투영 표본과 나무 수·투명도는 같다. 각 검토판 안에서 나무 숨기기→복원 시 고정 지면과 선택점·장면이 정확히 복구됐다. 선택 위치의 비교는 각 각도 안에서 검증했다.
- 가로 0.88의 골은 실제 전체 장면 1,288,320픽셀 중 130,882곳에서 RGB 채널이 8/255 이상 바뀌었다. 그러나 가까운 지면은 여전히 뿌옇고, 원경 골의 두 비탈은 충분히 드러나지 않았다. 원본 크기의 차이가 실제 공간감을 보장하지 않는다. 이 안을 기본으로 채택하지 않는다. 가까운 화면에서 원본 디테일이 80픽셀 캐시 표본 때문에 뭉개지는지 별도로 확인한다. 실제 물가 보호·비용·장기 안정성은 아직 검사하지 않았다.

![골과 능선의 가로 원경. 각 지형 왼쪽 기존, 오른쪽 실제 재질. 나무 표시 전후 비교.](g02-sourced-material-review.jpg)

[장면별 픽셀 차이](g02-sourced-material-summary.json). 지형·Core·저장·제품 기본값과 배포는 그대로다.
