# C03/K08: 337만 자 자연 저장, 실제 주소 이동·탭 경합·복귀
2026-12-28 KST. 정확한 GitHub Pages 489cf16eecb9f9fd316788ed8f51056722874770의 배포 파일 **158/158 Git blob SHA** 일치(기존 152개 바이트 재사용, 6개 공식 원본에서 받음). 앱 main e0031953dfbf8da99697b87a26c018e90cf2a68a, Core e84b0c7e8f600970e34b27cdcb7eea6d5f9a1d8f, WASM SHA256 4901b2a6efba93aa2115dc700badd058e683972a1b9dd1fcbef48444bdbdf563. 격리 루프백 일반 Chromium 158.0.8127.0, 390×844, DPR1. 실물폰/Safari/BFCache/전원장애는 미검증.
- 두 경우 모두 실제 앱 A가 보유한 Web Lock으로 일반 탭 B가 거절되었고 B의 저장 읽기·쓰기는 각각 0. A에서 다른 주소로 이동. 3,370,124자 출발 입력이 기존 세션 인계 상한을 넘어 별도 sessionStorage 인계 없음. B에서 정상 주소 재진입 시 m·전체 저장 바이트가 마지막 확정본과 정확히 같고 주민5, JS예외0, 쓰기 잠금 한 개, 대기0. 관측만 했고 실제 락·시간·저장 실패·닫기 이벤트 대체 없음.
- 자동 저장 전: A 마지막 화면 m805728인데 마지막 확정 저장 m805680. 주소 전환 및 B 재진입 첫 읽기 m805680, 2,527,592B SHA 0df879eb…; 재기동 후 표시 m805693. 미확정 48분은 복구되지 않았다.
- 자동 저장 후: A의 실제 커밋 m805777, 2,527,979B SHA 0699dbc8…, 마지막 화면 m805812. B 첫 읽기 3,370,640자 전체가 m805777 확정본과 같다. 첫 UI m805802. 미확정 35분은 복구되지 않았다.
- 실제 배포본의 주민 2명/전중후 6개 시점은 #1705 후보와 전부 동일, 시드42 정상 납품·시드874213954 물 채집 완료, JavaScript 예외0. 공식 외부 Chrome 기동 https://github.com/sjLim91/lifelens-ue/actions/runs/52225157132 ; 로컬 Chrome의 공개 URL 직접 연결은 ERR_EMPTY_RESPONSE여서 성공으로 세지 않음.
- 첫 주소 시험은 생존 시간 UI를 찾는 5초 제한으로 타임아웃됐다. 완료로 세지 않고, 실제 연결과 시간 요소가 함께 보일 때까지 기다리는 두 시험으로 판단. 별도 CDP quota=1 사전 실험 두 건은 native commit 성공으로 실제 용량 부족을 재현하지 못함. C03 전체 인수, 데이터 영구 무손실, OS/디스크 장애 또는 Safari 인수를 주장하지 않는다.

## 재현
정확한 gh-pages 커밋을 격리 디렉터리에 준비. Python Playwright와 Chromium이 있는 Linux에서 `LIFELENS_PAGES=/absolute/path/to/489cf16e LIFELENS_CHROMIUM=/path/to/chromium LIFELENS_INPUT_B64=/path/to/old-large.b64 python reproduce-natural-address.py`. 자동 커밋 후 가지는 같은 명령 끝에 `after` 추가. 기존 A08 자연 입력(접근 권한이 있는 인계본 SHA-256 0df879eb5d2bd74f7449d0965355b213976c5c5ea7070ed1e3165dc3af6c4ce9)을 재사용하고 이번 원본 증거에는 저장을 중복 넣지 않았다. OS·하드웨어·CPU에 따라 초와 게임 분은 달라질 수 있다. 판정은 시간 추정이 아닌 마지막 확인한 DB 원본과 재진입의 전체 바이트 비교이다. 주소 전환을 실제 디바이스 동작이나 동일 순간의 완료 보장으로 해석하지 않는다.
