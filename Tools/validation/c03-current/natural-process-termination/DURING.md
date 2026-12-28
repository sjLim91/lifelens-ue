# 추가: 실제 자동 저장 put 요청 성공과 거래 전체 확정 사이의 분리된 통제 시험
같은 공개 Core/3,370,124자 지정 자연 저장/완전히 별도 Chromium 프로필. 제품 함수와 세이브는 변경하지 않았다. 유일한 인위적 조건은 제품의 실제 자동저장 `IDBObjectStore.put` 호출에 관찰자를 달고, 성공 직후 **같은 거래에 읽기 전용 count**를 이어 붙여 종료 전 미확정 구간을 넓힌 것이다. 이 세 번째 실험만 통제 조건이며 정상 소요 시간·자연 발생 확률과 무관하다.

관측: m805830 (2,528,373B, SHA1185eb25…)에 실제 putIssued=true, putSucceeded=true. 닫기 전 확인: count 성공 201회, transaction complete=false, abort=false. 이때 직접 생성한 Chromium 그룹에 주입한 SIGKILL(-9). 같은 프로필 첫 IDB 읽기는 이전 확정 m805680의 2,527,592B 전부와 SHA0df879eb…/시드/저장 시각이 일치했다. 부분 B나 실패한 거래의 새 상태는 보이지 않음. 정상 한국어 제품 재개 m805706, 생존 인구5, JS 예외0. 앞선 별도 프로필에서 **동일한 B**가 transaction complete까지 이르면 실제 재개 시 같은 B의 전체 바이트가 남는 것과 대조한다.

이로써 해당 자연 입력의 브라우저 프로세스 중단 전·중·후 경계만 관찰했다. 물리 전원·브라우저가 아닌 OS 손상, Safari BFCache, 실물 기기는 미확인. private 입력 원문 및 프로필 데이터 공개 금지. 재현: 기존 README 절차의 동일 Pages/입력으로 `LIFELENS_CHROMIUM=/path/to/chromium python during-repro.py`.
