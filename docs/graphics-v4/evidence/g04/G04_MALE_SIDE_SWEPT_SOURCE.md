# G04 남성 주민의 비대칭 머리 실루엣 준비

실제 남성 원본에서 두피와 얼굴은 고정하고 정수리 머리카락 끝만 옆·앞으로 흐르게 했다. 기존에 쓰는 MakeHuman CC0 머리와 Quaternius UAL 골격을 사용했다. 기존 걷기 그림과 주민별 외형 연결은 그대로다. 이 시안은 얼굴 전체나 새 헤어 자산이 확정됐다는 뜻이 아니다.

![실제 UAL 걸음에서 본 8방향의 기존/후보. 각 칸에 원래 그림 크기와 확대를 같이 표시.](g04-male-side-swept-source.jpg)

- 정확한 남성 원본 GLB SHA-256 `6bc28535ad7b630a88802b444e163687b4c5369b7b8374ce47c4b00fad42a050`, 기존 UAL1 Git blob `4fccf561b9b2ef73f611efe21981ef8739080065`. 머리 메시 2,061점 중 960점만 이동. 피부·눈·머리 재료·뼈·가중치·텍스처 원본은 바꾸지 않았다.
- Blender 96×112픽셀에서 정지와 걷기 8방향·두 시점, 원본과 후보 32쌍을 렌더링했다. 알파 128을 경계로 머리 실루엣이 한 자세당 9~33픽셀 달라졌다. 아래쪽 45행 이후에 알파 32 초과 변화가 없고 양쪽 불투명 픽셀의 RGB 최대 차이 24 초과도 없었다. 머리·골반·양손·양발 뼈 좌표는 전 자세 일치했고 걸음의 두 시점은 달랐다.
- [Blender 측정값](g04-male-side-swept-source-metrics.json), [원본 관절 좌표](g04-male-side-swept-source-poses.json), [재현 스크립트](https://github.com/sjLim91/lifelens-ue/blob/40b8b51ca0e35e82ad7668afbbcd74a5bb03d812/validation/g04-native-swept/blender-study.py).
- [동일 입력과 기존 Three.js의 모바일 Chrome 검사](https://github.com/sjLim91/lifelens-ue/actions/runs/47285195292) 통과. 같은 96×112 그림의 원본·후보 32쌍 모두 알파 실루엣 9~33픽셀 차이를 재현했고 같은 시점의 여섯 뼈 좌표와 하체·발 비교는 변화 0이었다. 얼굴이 정면인 포즈, 특히 315도 부근에서 머리끝 차이를 확인했다. 이 화면은 원본 모델 실험이고 실제 게임의 복장, 기존 아틀라스, 주민별 연결은 아직 확인하지 않았다. 옷·발 기준점·시뮬레이션·기본 자산·배포는 변경하지 않는다.

![Chrome WebGL 캡처. 각 방향에서 왼쪽 원본, 오른쪽 비대칭 시안.](g04-male-side-swept-webgl.jpg)
