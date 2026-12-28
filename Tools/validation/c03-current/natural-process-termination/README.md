# C03 / C04 / K08 · 기존 대형 자연 저장에서 Chromium 실제 프로세스 종료

공개 Pages [c1f8a702](https://github.com/sjLim91/lifelens-ue/tree/c1f8a70229f4089fb1cd426846d562bfb7983283), 실행 Core `4d0412eb909026416c0862fa3999a4365613f694`, JS `d2b43cb7030e966efac0f446633de821274716400ad12ab0983fc97692752642`, WASM `9b0bd6218dd00cf17b413abf9d331f8563dfd7d2fa1e936cd3cad42c1deacbed`. 정확한 공개 빌드를 루프백에서 재생했으며 신규 제품 코드·저장 형식·데이터 정책을 바꾸지 않았다.
- 지정된 원본은 #1419 자연 저장의 seed 874213954 m805680, 3,370,124 Base64자/2,527,592B, SHA256 `0df879eb5d2bd74f7449d0965355b213976c5c5ea7070ed1e3165dc3af6c4ce9`. 원본은 기존 비공개 Library의 `LifeLens_1419_official_Chromium_IndexedDB_evidence.zip` 속 `old-large.b64`로만 회수. 공개 브랜치 및 새 증거 패키지에 원문이나 저장 내용을 넣지 않았다.
- Chromium 158.0.8127.0, 390×844, Linux. 직접 생성된 1회용 전용 프로세스그룹만 SIGKILL(-9). 페이지 닫기·pagehide 이벤트 호출이나 정상적인 CDP 종료로 대신하지 않았다. 쓰기 전/후는 별도 프로필·프로세스, 동일 원본.
- **첫 자동 저장 전:** 브라우저에서 본 m805708, 확정 m805680. 프로세스 강제 종료 뒤 동일 프로필에서 앱이 로딩되기 전 첫 IndexedDB 읽기의 2,527,592B 전 내용·시간·SHA256이 일치. 정상 한국어 앱 재개 m805706/인구5/JS 오류0. 28분은 확정 저장 밖: 원본에서 자동 진행이 이어진 시각과 복구된 저장 시간을 혼동하지 않는다.
- **제품 자동 저장 후:** 실제 확정 m805830, 2,528,373B, SHA256 `1185eb253c1e25143c7f8a5354cfc57d7332d2cbeaca149225a9c76009a3ec67`. 종료 직전 읽기(m805830) → SIGKILL → 같은 프로필 첫 읽기 전 내용·시간·SHA256 일치. 정상 제품 m805858/인구5/JS 오류0.
- 이 두 재현은 교차 프로세스 재개에서의 확정 데이터 보존만 보여준다. 저장을 하는 도중의 전원 차단, OS/파일시스템 crash, Safari BFCache, 실물 Android, 모든 환경의 영구 성공은 미확인이다. 신규 결함이나 근거 없는 C03/C04 전체 완료로 집계하지 않는다.

## 재현
Python Playwright와 표준 Chromium이 설치된 Linux에서, 증거 디렉터리 옆 `public/`에 정확한 Pages 정적 트리를 두고 권한 있는 `old-large.b64`를 `private-input.b64`로 복사한다. `LIFELENS_CHROMIUM=/path/to/chromium python crash-repro.py before after`. 자신의 주 브라우저, 기존 사용자 프로필 또는 외부 서비스는 사용하지 않는다. UI 초기 로딩·장치 속도에 따라 보이는 시각은 다를 수 있다. 판정 조건은 임의의 시각 일치가 아니라, 사용자 해석과 독립적인 **직전 확정 원본 전체 바이트·시드·저장 시각·정상 재개**다.

