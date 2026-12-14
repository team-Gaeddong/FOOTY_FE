# 백엔드 API 스냅샷

출처: 공통·기존 API는 `team-Gaeddong/FOOTY_BE` `develop` 커밋 `ea0ce52`(2026-10-21)의 컨트롤러·DTO·서비스 예외·에러 코드·보안 설정. 경기 목록 API는 `db07e6b`(2026-10-23), 재경기 API와 생성 응답은 `5262aa9`(2026-10-28), 전술 배치도 API는 `051d972`(2026-10-29, BE PR #46 병합), 참가 선수 조회·실력 매기기 API는 `d7c85db`(2026-11-03), 라인업 조회·확정 API와 경기 상세 조회·경기 참가 API는 `develop` `8d2b767`(2026-11-04, BE PR #53·#55 병합), 악성 유저 신고 API는 `develop` `45a362b`(2026-11-16, BE PR #67 병합)의 컨트롤러·DTO·서비스·에러 코드를 대조했다. 밸런스 작성 API는 `develop` `45a362b`(2026-11-13, BE PR #61 병합)를, 밸런스 취합 API는 `develop` `7265d7e`(2026-11-20 조회, BE PR #65 병합)를, 경기 MVP 투표 API는 BE PR #72 병합 커밋 `30bcc06`(2026-11-16)을 대조했다. 경기 삭제 API는 BE PR #76 병합 커밋 `develop` `1750741`(2026-11-20)을 대조했다.  의견 투표 API는 BE PR #79 병합 커밋 `976e9ef`(2026-11-20)를 대조했다. 이 코드는 BE PR #73 병합(`7265d7e`)에서 develop에서 빠졌고 BE PR #81로 복구 중이다(정책 번호는 D-34 → D-35). 팀 직접 편성 API(`PUT /games/{gameId}/lineups/latest/teams`)는 처음에 BE 이슈 #82 브랜치를 대조했고, BE PR #85 병합 커밋 `8703ba7`(2026-11-20)로 `develop`에 들어간 것을 2026-11-27에 확인했다. 팀 확정 취소·경기 후 선수 평점·선수 목록 평점 API와 프로필 `rating`의 `null`은 `develop` `723b378`(2026-11-27, BE PR #95·#96·#97 병합)의 컨트롤러·DTO·서비스·에러 코드를 대조했다(BE D-38·D-40·D-41·D-42). 결정 근거는 BE `docs/harness/decisions.md`다. 기준은 BE 코드이며, 이 문서와 다르면 BE 코드를 따르고 차이를 보고한다(AGENTS.md 1장). 연동 작업 전에는 아래 "다시 확인하는 방법"으로 최신 코드와 대조한다.

## 공통

- 서버 주소·프록시: 개발 중에는 Vite proxy `/api` → BE(FD-06 확정). 배포는 FD-16. 경로에 버전·`/api` 접두사가 없다(BE D-07). BE CORS는 미결정(BE D-15)
- 인증: `Authorization: Bearer {accessToken}`. 토큰이 없으면 `401 GLOBAL_401_1`, 잘못된·만료된·로그아웃한 토큰이면 `401 AUTH_401_2`·`AUTH_401_3`·`AUTH_401_5`
- 성공 응답: 래퍼 없이 DTO 그대로(BE D-03). 본문이 없는 성공은 `204`
- 에러 응답: `{"code": string, "message": string}` + HTTP 상태(BE D-04). `code`는 `{도메인}_{HTTP 상태}_{순번}`
- 요청 본문을 읽을 수 없거나(JSON 오류) `@Valid` 검증에 실패하면 `400 GLOBAL_400_1`
- 날짜·시간: BE `LocalDateTime`(시간대 오프셋 없음), 서비스 시각은 `Asia/Seoul` 기준이다. FE는 입력한 한국시간을 `YYYY-MM-DDTHH:mm:ss`로 보낸다
- 온보딩 미완료 회원은 `PATCH /members/me/onboarding`, `POST /auth/logout`, `DELETE /members/me` 외의 인증 API에서 `403 MEMBER_403_1`을 받는다. BE는 토큰이 아니라 DB의 온보딩 여부를 보므로 온보딩 직후 바로 풀린다. `POST /auth/token`·`POST /auth/reissue`는 인증 없이 열려 있다

## 로그인 흐름 (BE D-05a~e)

1. 브라우저를 `{BE 주소}/oauth2/authorization/google`로 이동한다(fetch가 아닌 페이지 이동). Google 콜백(`/login/oauth2/code/google`)은 Spring Security가 처리한다
2. BE가 `OAUTH_REDIRECT_URI`(BE 환경변수, FE 콜백 주소)로 리다이렉트한다. 토큰은 URL에 싣지 않는다
   - 성공: `?code={1회용 코드}` — 1분 동안 한 번만 교환할 수 있다
   - 실패: `?error=login_failed` — Google 로그인 실패와, Google 로그인은 됐지만 BE의 회원 저장·코드 발급이 실패한 경우 모두 같은 값(BE #11)
3. `POST /auth/token` `{ "code" }` → `200 TokenResponse`
4. `onboarded`가 `false`면 온보딩 화면으로 보낸다(`TokenResponse` 주석). 온보딩 완료는 `PATCH /members/me/onboarding`, 이어서 선호 포지션은 `PUT /members/me/positions`
5. access가 만료되면(30분) `POST /auth/reissue` `{ "refreshToken" }` → 새 `TokenResponse`. refresh는 회전되어 이전 값은 다시 쓸 수 없다. 같은 refresh로 동시에 보내면 하나만 성공하고 나머지는 `401 AUTH_401_4`이므로, 재발급은 한 번에 하나만 보낸다(FE `refreshSession`이 동시 요청을 하나로 합침)
6. 로그아웃은 `POST /auth/logout` → `204`. BE가 refresh를 지우고 access를 남은 만료 시간 동안 블랙리스트에 둔다

탈퇴한 회원이 같은 Google 계정으로 다시 로그인하면 계정이 복구된다(BE D-05d).

## 엔드포인트

| 메서드·경로 | 인증 | 요청 | 성공 | 이 API의 에러 | BE 이슈 |
|---|---|---|---|---|---|
| `GET /oauth2/authorization/google` | 없음(페이지 이동) | — | 302 → 콜백 `?code=` | 콜백 `?error=login_failed` | #5 |
| `POST /auth/token` | 없음 | `{ code }` | 200 `TokenResponse` | `GLOBAL_400_1`(빈 값), `AUTH_401_1`(없음·만료·사용됨·탈퇴 회원) | #5 |
| `POST /auth/reissue` | 없음 | `{ refreshToken }` | 200 `TokenResponse` | `GLOBAL_400_1`(빈 값), `AUTH_401_4`(저장된 값과 다름·탈퇴 회원), 토큰 자체 오류는 `AUTH_401_x` | #5 |
| `POST /auth/logout` | Bearer | — | 204 | 인증 에러 | #5 |
| `PATCH /members/me/onboarding` | Bearer | `{ nickname }` | 204 | `MEMBER_400_1`, `MEMBER_404_1`(회원 없음·탈퇴), `MEMBER_409_1`, `MEMBER_409_2`(이미 쓰는 닉네임, BE PR #69) | #3, #68 |
| `PUT /members/me/positions` | Bearer + 온보딩 | `{ positions }` | 204 | `MEMBER_400_2`, `GLOBAL_400_1`(없는 포지션 값), `MEMBER_403_1`, `MEMBER_404_1` | #16 |
| `DELETE /members/me` | Bearer | — | 204 | `MEMBER_404_1` | #3 |
| `GET /members/me` | Bearer + 온보딩 | — | 200 `MyProfileResponse` | `MEMBER_403_1`, `MEMBER_404_1` | #1 |
| `POST /games` | Bearer + 온보딩 | `CreateGameRequest` | 201 `CreateGameResponse` | `GLOBAL_400_1`(형식·필수·길이), `GAME_400_2`(정원), `GAME_400_4`(팀 수), `GAME_400_3`(일시), `MEMBER_404_1`(없는·탈퇴 회원), `MEMBER_403_1` | #2, #22 |
| `GET /games` | Bearer + 온보딩 | `page`(0부터, 기본 0), `size`(1~100, 기본 20) 쿼리. 선택 필터(모두 AND, 생략하면 이전과 같다): `from`·`to`(경기 날짜 `yyyy-MM-dd`, 둘 다 그 날 포함, 한쪽만 가능), `status`(`RECRUITING`·`CONFIRMED`·`FINISHED`, 쉼표 또는 반복으로 여러 개), `role`(`host`=내가 파티장, `joined`=내가 참가 선수·직접 만든 경기 포함, 대소문자 무관) | 200 `ListGamesResponse` | `GLOBAL_400_1`(잘못된 페이지·크기, `from`이 `to`보다 늦음, 날짜 형식, 알 수 없는 `status`·`role`), 인증·온보딩 에러 | #14, BE #86·D-37 |
| `POST /games/{gameId}/rematch` | Bearer + 온보딩, 원본 파티장 | `{ playDate }` | 201 `CreateGameResponse` | `GLOBAL_400_1`, `GAME_400_3`, `GAME_403_1`, `GAME_404_1`, `GAME_409_2`, 인증·온보딩 에러 | #30 |
| `POST /games/{gameId}/notices` | Bearer + 온보딩, 경기 파티장 | `{ title, content }` | 201 `CreateNoticeResponse` | `GLOBAL_400_1`(필수·제목 길이), `GAME_403_1`, `GAME_404_1`, 인증·온보딩 에러 | BE #57 |
| `GET /games/{gameId}/notices` | Bearer + 온보딩, 경기 파티장 또는 참여자 | — | 200 `{ notices: NoticeResponse[] }`(최신순) | `GAME_403_1`, `GAME_404_1`, 인증·온보딩 에러 | BE #59 |
| `GET /games/{gameId}/notices/{noticeId}` | Bearer + 온보딩, 경기 파티장 또는 참여자 | — | 200 `NoticeResponse` | `GAME_403_1`, `GAME_404_1`, 인증·온보딩 에러 | BE #59 |
| `POST /games/{gameId}/polls` | Bearer + 온보딩, 파티장 | `CreatePollRequest` | 201 `PollResponse` | `GLOBAL_400_1`(필수값·빈 문자열·길이), `POLL_400_1`(선택지 2~10개·중복), `POLL_400_2`(지난 마감), `GAME_403_1`, `GAME_404_1`, 인증·온보딩 에러 | BE #78, PR #79·#81 |
| `GET /games/{gameId}/polls` | Bearer + 온보딩, 파티장·경기 참가 회원 | — | 200 `ListPollsResponse` | `POLL_403_1`, `GAME_404_1`, 인증·온보딩 에러 | BE #78 |
| `GET /games/{gameId}/polls/{pollId}` | Bearer + 온보딩, 파티장·경기 참가 회원 | — | 200 `PollResponse` | `POLL_403_1`, `GAME_404_1`, `POLL_404_1`(없음·다른 경기), 인증·온보딩 에러 | BE #78 |
| `PUT /games/{gameId}/polls/{pollId}/answers` | Bearer + 온보딩, 파티장·경기 참가 회원 | `{ optionIds }` | 200 `PollResponse` | `GLOBAL_400_1`, `POLL_400_3`(단일 선택에 여러 개), `POLL_400_4`(같은 선택지 중복), `POLL_403_1`, `GAME_404_1`, `MEMBER_404_1`, `POLL_404_1`, `POLL_404_2`(이 투표의 선택지가 아님), `POLL_409_1`(마감), `POLL_409_2`(동시 응답), 인증·온보딩 에러 | BE #78 |
| `POST /games/{gameId}/balance-reviews` | Bearer + 온보딩, 경기 참가 회원 | `CreateBalanceReviewRequest` | 201 `CreateBalanceReviewResponse` | `GLOBAL_400_1`(점수 범위·의견 길이·없는 사유 값), `BALANCE_400_1`(사유 중복), `BALANCE_403_1`(참가하지 않은 회원), `GAME_404_1`, `MEMBER_404_1`, `BALANCE_409_1`(종료 전 경기), `BALANCE_409_2`(이미 작성), 인증·온보딩 에러 | BE #61, D-28 |
| `GET /games/{gameId}/balance-reviews/me` | Bearer + 온보딩, 로그인 회원 누구나(본인 것만) | — | 200 `MyBalanceReviewResponse` | `GAME_404_1`, 인증·온보딩 에러 | BE #87, PR #89, D-39 |
| `GET /games/{gameId}/balance-reviews/summary` | Bearer + 온보딩, 파티장·경기 참가자 | — | 200 `BalanceSummaryResponse` | `BALANCE_403_2`(파티장·참가자 아님), `GAME_404_1`, `LINEUP_404_2`(전원 작성 후 라인업 없음), 인증·온보딩 에러 | BE #64, D-29 |
| `POST /games/{gameId}/mvp-votes` | Bearer + 온보딩, 경기 참가 회원·종료 경기 | `{ gamePlayerId }` | 201 `CreateMvpVoteResponse` | `GLOBAL_400_1`, `MVP_400_1`(본인 선택), `MVP_403_1`(비참가자), `GAME_404_1`, `GAME_404_2`(경기 선수가 아님), `MVP_409_1`(종료 전), `MVP_409_2`(이미 투표), 인증·온보딩 에러 | BE #70, PR #72 |
| `GET /games/{gameId}/mvp-votes/me` | Bearer + 온보딩 | — | 200 `MyMvpVoteResponse` | `GAME_404_1`, 인증·온보딩 에러 | BE #70, PR #72 |
| `GET /games/{gameId}/mvp-votes/result` | Bearer + 온보딩, 해당 경기 투표 회원 | — | 200 `MvpResultResponse` | `MVP_403_2`(투표하지 않은 회원), `GAME_404_1`, 인증·온보딩 에러 | BE #70, PR #72 |
| `GET /games/{gameId}` | Bearer + 온보딩 | — | 200 `GameDetailResponse` | `GAME_404_1`(없음·삭제), 인증·온보딩 에러 | #54 |
| `PATCH /games/{gameId}/finish` | Bearer + 온보딩, 파티장 | — | 200 `GameDetailResponse`(종료 후) | `GAME_403_1`(파티장 아님), `GAME_404_1`, `GAME_409_4`(팀 확정 경기가 아님·이미 종료), 인증·온보딩 에러 | BE #71, D-34 |
| `DELETE /games/{gameId}` | Bearer + 온보딩, 파티장·종료 전 경기 | — | 204 | `GAME_403_1`(파티장 아님), `GAME_404_1`(없음·이미 삭제), `GAME_409_5`(종료된 경기), 인증·온보딩 에러 | #74, PR #76 |
| `GET /games/{gameId}/players` | Bearer + 온보딩 | — | 200 `ListGamePlayersResponse` | `GAME_404_1`, 인증·온보딩 에러 | |
| `POST /games/{gameId}/players` | Bearer + 온보딩, 회원 본인 | `JoinGameRequest` | 201 `JoinGameResponse` | `MEMBER_400_2`(1~4개·중복·빈 값), `GLOBAL_400_1`(없는 포지션 값), `MEMBER_404_1`, `GAME_404_1`, `GAME_409_1`(모집 중 아님), `GAME_409_3`(이미 참가), 인증·온보딩 에러 | #32, #36 |
| `GET /games/{gameId}/players/ratings` | Bearer + 온보딩, 파티장 | — | 200 `ListPlayerRatingsResponse` | `GAME_403_1`, `GAME_404_1`, 인증·온보딩 에러 | BE #93, D-41 |
| `PATCH /games/{gameId}/players/ratings` | Bearer + 온보딩, 파티장·종료된 경기 | `UpdatePlayerRatingsRequest` | 204 | `GLOBAL_400_1`(빈 목록·형식), `GAME_400_1`(같은 선수 중복), `GAME_400_5`(1.0~10.0 밖·0.5 단위 아님), `GAME_400_6`(파티장 본인), `GAME_403_1`, `GAME_404_1`, `GAME_404_2`(이 경기 선수가 아님), `GAME_409_6`(종료 전 경기), 인증·온보딩 에러 | BE #93, D-41 |
| `PATCH /games/{gameId}/players/skill-levels` | Bearer + 온보딩, 파티장 | `UpdateSkillLevelsRequest` | 204 | `GLOBAL_400_1`(빈 목록·1~10 밖), `GAME_400_1`(같은 선수 중복), `GAME_403_1`, `GAME_404_1`, `GAME_404_2`(이 경기 선수가 아님), 인증·온보딩 에러 | #19 |
| `PUT /games/{gameId}/players/{gamePlayerId}/positions` | Bearer + 온보딩, 파티장 | `UpdatePlayerPositionsRequest` | 204 | `MEMBER_400_2`(1~4개·중복·빈 값), `GLOBAL_400_1`(없는 포지션 값), `GAME_403_1`, `GAME_404_1`, `GAME_404_2`(이 경기 선수가 아님), `GAME_409_1`(모집 중 아님), 인증·온보딩 에러 | #17 |
| `POST /games/{gameId}/lineups` | Bearer + 온보딩, 파티장 | — | 201 `LineupResponse` | `GAME_403_1`, `GAME_404_1`, `LINEUP_409_1`(이미 있음), (실력 미입력 선수는 거부하지 않는다: 언랭크, `LINEUP_409_2`는 BE PR #99에서 삭제), `LINEUP_409_3`(선수 2명 미만), 인증·온보딩 에러 | #40, #42 |
| `GET /games/{gameId}/lineups/latest` | Bearer + 온보딩 | — | 200 `LineupResponse` | `GAME_404_1`, `LINEUP_404_2`, 인증·온보딩 에러 | #49 |
| `PATCH /games/{gameId}/lineups/confirm` | Bearer + 온보딩, 파티장 | — | 200 `LineupResponse` (`isConfirmed: true`) | `GAME_403_1`, `GAME_404_1`, `GAME_409_1`(모집 중인 경기 아님), `LINEUP_404_2`, 인증·온보딩 에러 | #48 |
| `PATCH /games/{gameId}/lineups/confirm/cancel` | Bearer + 온보딩, 파티장 | — | 200 `LineupResponse` (`isConfirmed: false`) | `GAME_403_1`, `GAME_404_1`, `LINEUP_409_5`(팀 확정 경기가 아님: 모집 중·종료), `LINEUP_404_2`, 인증·온보딩 에러 | BE #92, D-40 |
| `PUT /games/{gameId}/lineups/latest/teams` | Bearer + 온보딩, 파티장 | `UpdateLineupTeamsRequest` | 200 `LineupResponse` | `GLOBAL_400_1`(형식), `LINEUP_400_1`(선수 중복), `LINEUP_400_2`(라인업에 없는 선수), `LINEUP_400_3`(팀 목록이 라인업과 다름), `LINEUP_400_4`(선수 누락), `LINEUP_400_5`(빈 팀), `GAME_403_1`, `GAME_404_1`, `GAME_409_1`(모집 중 아님), `LINEUP_404_2`, `LINEUP_409_4`(확정된 팀), 인증·온보딩 에러 | BE #82 |
| `GET /games/{gameId}/teams/{teamId}/tactic` | Bearer + 온보딩 | — | 200 `TacticResponse` | `GAME_404_1`, `LINEUP_404_1`(경기에 속하지 않은 팀), 인증·온보딩 에러 | #45 |
| `PUT /games/{gameId}/teams/{teamId}/tactic` | Bearer + 온보딩, 파티장 | `UpdateTacticRequest` | 200 `TacticResponse` | `GLOBAL_400_1`(좌표 범위·자릿수, 11명 초과, 포메이션 20자 초과), `LINEUP_400_1`(중복 배치), `LINEUP_400_2`(팀원 아님), `GAME_403_1`, `GAME_404_1`, `LINEUP_404_1`, `LINEUP_409_4`(확정된 팀), 인증·온보딩 에러 | #45 |
| `POST /games/{gameId}/reports` | Bearer + 온보딩, 그 경기에 참가한 회원 | `CreateReportRequest` | 201 `CreateReportResponse` | `REPORT_400_1`(자기 신고), `GLOBAL_400_1`(필수값 누락·없는 사유 값·상세 500자 초과), `REPORT_403_1`(참가하지 않은 신고자), `GAME_404_1`, `MEMBER_404_1`(없거나 탈퇴한 피신고자), `GAME_404_2`(그 경기에 참가하지 않은 피신고자), `REPORT_409_1`(대기 중인 같은 신고), 인증·온보딩 에러 | #66 |

닉네임 검증(BE `MemberService`): 앞뒤 공백을 `strip()`으로 지운 뒤 **코드 포인트 수**로 2~10자. FE에서 같은 규칙으로 미리 검사하려면 `[...nickname.trim()].length`처럼 코드 포인트로 센다.

닉네임 중복 불가(BE D-05e 2026-11-16 변경, BE 이슈 #68): 공백을 지운 값이 다른 회원의 닉네임과 완전히 같으면(대소문자 구분) `409 MEMBER_409_2`다. 탈퇴한 회원의 닉네임도 계속 점유한다. 검사 순서는 길이(`MEMBER_400_1`) → 회원(`MEMBER_404_1`) → 이미 온보딩(`MEMBER_409_1`) → 중복(`MEMBER_409_2`)이다. **이 항목은 BE PR #69(`f21352f`) 기준이며 작성 시점(2026-11-16)에 `develop`에 병합되지 않았다.** 병합 뒤 `develop` 코드와 다시 대조한다.

## 요청·응답 본문

`TokenResponse`

| 필드 | 타입 | 설명 |
|---|---|---|
| `accessToken` | string | |
| `refreshToken` | string | |
| `onboarded` | boolean | `false`면 온보딩 필요 |

`UpdatePositionsRequest`(회원), `UpdatePlayerPositionsRequest`(경기별 선수)

| 필드 | 타입 | 규칙 |
|---|---|---|
| `positions` | string[] | `GK`·`DF`·`MF`·`FW` 중 1~4개, 중복 없음. 순서가 우선순위 |

경기별 선수 포지션(`PUT /games/{gameId}/players/{gamePlayerId}/positions`, BE `0d41428`, BE D-13)은 파티장만, `RECRUITING` 경기에서만 바꿀 수 있고 보낸 목록으로 전부 교체한다. 회원 선호 포지션은 바뀌지 않는다.

`MyProfileResponse`

| 필드 | 타입 | 설명 |
|---|---|---|
| `memberId` | number | |
| `email` | string | |
| `nickname` | string | |
| `rating` | number \| null | 회원 평점(BE `BigDecimal`, 소수 둘째 자리). 종료된 경기에서 받은 **경기 후 평점의 평균**이고, 평점을 받은 경기가 2개 미만이면 `null`(BE D-38 2026-11-27 변경) |
| `onboarded` | boolean | |
| `positions` | `{ position, priority }[]` | `position`은 `GK`·`DF`·`MF`·`FW` 중 하나, `priority`는 1부터(오름차순 정렬). 선호 포지션이 없으면 빈 배열 |

`CreateGameRequest`

| 필드 | 타입 | 규칙 |
|---|---|---|
| `title` | string | 필수, 공백만은 불가, 100자 이하 (`GLOBAL_400_1`) |
| `playDate` | string(`LocalDateTime`) | 필수, 현재(`Asia/Seoul`) 이후 (`GAME_400_3`) |
| `location` | string | 필수, 공백만은 불가, 200자 이하 (`GLOBAL_400_1`) |
| `maxPlayers` | number | 필수, 2~30 (`GAME_400_2`) |
| `teamCount` | number | 선택, 없으면 2. 2 이상이고 `maxPlayers` 이하 (`GAME_400_4`) |

`RematchGameRequest`

| 필드 | 타입 | 규칙 |
|---|---|---|
| `playDate` | string(`LocalDateTime`) | 필수, 현재(`Asia/Seoul`) 이후 |

`CreateNoticeRequest` (`POST /games/{gameId}/notices`)

| 필드 | 타입 | 규칙 |
|---|---|---|
| `title` | string | 필수, 공백만은 불가, 100자 이하 (`GLOBAL_400_1`) |
| `content` | string | 필수, 공백만은 불가 (`GLOBAL_400_1`) |

`NoticeResponse` (`POST /games/{gameId}/notices`, `GET /games/{gameId}/notices/{noticeId}`)

| 필드 | 타입 | 설명 |
|---|---|---|
| `id` | number | 공지 ID |
| `title` | string | 공지 제목 |
| `content` | string | 공지 내용 |
| `createdAt` | string(`LocalDateTime`) | 작성 시각 |

`ListNoticesResponse` (`GET /games/{gameId}/notices`)는 `{ notices: NoticeResponse[] }`이며, 작성 시각 내림차순으로 정렬한다. 공지가 없으면 빈 배열이다. 삭제되지 않은 경기의 파티장만 공지를 쓸 수 있고, 파티장과 경기 참여자는 공지를 조회할 수 있다.

`CreateBalanceReviewRequest` (`POST /games/{gameId}/balance-reviews`, BE D-28)

| 필드 | 타입 | 규칙 |
|---|---|---|
| `score` | number | 필수, 1~10 정수 (`GLOBAL_400_1`) |
| `reasons` | string[] | 선택(생략하면 빈 목록), 중복 불가(`BALANCE_400_1`). 값: `OUR_TEAM_TOO_WEAK`(우리 팀이 너무 못한다)·`OPPONENT_TOO_STRONG`(상대 팀이 너무 잘한다)·`SKILL_GAP`(개인 실력 차이가 컸다)·`POSITION_MISMATCH`(포지션 배치가 안 맞았다)·`HEADCOUNT_MISMATCH`(인원이 안 맞았다)·`WELL_BALANCED`(팽팽하고 재밌었다) |
| `comment` | string | 선택, 500자 이하(`GLOBAL_400_1`). 공백만이면 `null`로 저장 |

`CreateBalanceReviewResponse`: `id`, `gameId`, `score`, `reasons`, `comment`, `createdAt`(`LocalDateTime`). 확인 순서는 참가 여부(`BALANCE_403_1`) → 경기 종료(`BALANCE_409_1`) → 중복 작성(`BALANCE_409_2`)이다. 작성 여부는 `GET /games/{gameId}/balance-reviews/me`(BE D-39)로 미리 조회한다.

`MyBalanceReviewResponse` (`GET /games/{gameId}/balance-reviews/me`, BE D-39): `{ gameId, reviewed, review }`. 작성했으면 `review`는 `CreateBalanceReviewResponse`와 같은 `{ id, gameId, score, reasons, comment, createdAt }`(사유는 고른 순서), 작성 전이면 `reviewed=false`·`review=null`이다. **참가하지 않은 회원이나 종료 전 경기도 오류가 아니라 미작성**으로 응답하고(작성 가능 여부는 알려 주지 않는다), 없거나 삭제된 경기만 404 `GAME_404_1`이다.

`BalanceSummaryResponse` (`GET /games/{gameId}/balance-reviews/summary`, BE D-29)

| 필드 | 타입 | 설명 |
|---|---|---|
| `gameId` | number | |
| `completed` | boolean | 작성 대상 전원이 작성했으면 `true`. 작성 대상은 탈퇴하지 않은 회원 참가 선수(비회원 제외) |
| `requiredCount` | number | 작성 대상 수 |
| `reviewedCount` | number | 작성한 평가 수 |
| `averageScore` | number \| null | 전체 평균(BE `BigDecimal`, 소수 둘째 자리 반올림). `completed=false`면 `null` |
| `teams` | `TeamResponse[]` | 가장 높은 `version` 라인업의 팀, 팀 ID 오름차순. `completed=false`면 빈 배열 |

`TeamResponse`: `teamId`, `name`, `reviewCount`(그 팀에 배정된 작성자의 평가 수), `averageScore`(number \| null, 평가가 없으면 `null`), `reasonCounts`(사유 6개 전부를 키로 가진 객체, 고른 사람 수, 0 포함), `reviews`(`{writerId, nickname, score, reasons, comment}[]`, 작성 순). `comment`는 `null`일 수 있다. 팀에 배정되지 않은 작성자는 전체 평균에만 들어간다. 계산은 조회할 때마다 하며 저장하지 않고, `member.rating`도 바꾸지 않는다. 경기 상태 제한은 없다.

`CreateGameResponse` (`POST /games`, `POST /games/{gameId}/rematch`)

| 필드 | 타입 | 설명 |
|---|---|---|
| `id` | number | |
| `hostId` | number | 파티장(경기 생성자) |
| `title`, `playDate`, `location`, `maxPlayers`, `teamCount` | | 요청과 같은 뜻. 재경기는 원본에서 복사(`playDate`만 새 값) |
| `status` | string | `RECRUITING`·`CONFIRMED`·`FINISHED` 중 하나 |
| `createdAt` | string(`LocalDateTime`) | |

`RematchGameRequest`: `{ "playDate": "2026-11-01T10:00:00" }`. `playDate`는 필수이며 한국시간 기준 현재 이후여야 한다. 삭제되지 않은 `FINISHED` 경기의 원본 파티장만 호출할 수 있다. 제목·장소·최대 인원·팀 수를 복사한 새 `RECRUITING` 경기를 만들고, 원본 경기와 참가 선수 목록은 그대로 둔다. 원본 경기 ID를 저장하는 컬럼은 없다.

`ListGamesResponse` (`GET /games`)

| 필드 | 타입 | 설명 |
|---|---|---|
| `games` | `GameSummaryResponse[]` | 삭제되지 않은 경기(필터를 주면 그 조건에 맞는 것만). 지난 경기 포함, `playDate`·`id` 오름차순 |
| `page` | number | 현재 페이지(0부터) |
| `size` | number | 페이지 크기 |
| `totalElements` | number | 전체 경기 수 |
| `totalPages` | number | 전체 페이지 수. 경기가 없으면 0 |

`GameSummaryResponse`: `id`, `hostId`, `title`, `playDate`, `location`, `maxPlayers`, `teamCount`, `status`, `playerCount`(후보 포함 참가 선수 수, 경기 상세 D-25와 같은 기준). `status`는 `RECRUITING`·`CONFIRMED`·`FINISHED` 중 하나다. 파티장 닉네임과 요청자 기준 참가 여부(`isJoined`)는 목록 응답에 없다.

날짜 범위(`from`·`to`)를 줘도 페이지 규칙은 그대로다(`size` 최대 100). 홈 화면처럼 7일치를 한 번에 받을 때는 `size=100`으로 요청하고 `totalElements`가 `size`를 넘으면 다음 쪽을 더 받는다. `from`은 그 날 0시부터, `to`는 다음 날 0시 전까지이고 `playDate`는 시간대 없는 서버(`Asia/Seoul`) 기준 일시다. BE D-37 기준 미결정: 날짜 범위를 주면 페이지 없이 전부 내려 줄지, 기본 정렬을 예정 경기 우선으로 바꿀지, 목록에 `isJoined`를 넣을지. 이 필터와 `playerCount`는 BE `develop` `be934a8`(2026-11-23, BE PR #88 병합)에서 대조했다.

`GameDetailResponse` (`GET /games/{gameId}`, BE `8d2b767`, BE D-25)

| 필드 | 타입 | 설명 |
|---|---|---|
| `id`, `title`, `playDate`, `location`, `maxPlayers`, `teamCount`, `status` | | `GameSummaryResponse`와 같은 뜻 |
| `createdAt` | string | 경기를 만든 시각(`LocalDateTime`) |
| `host` | `{ id, nickname }` | 파티장 |
| `playerCount` | number | 후보를 포함한 참가 선수 수. 참가가 `maxPlayers`를 넘을 수 있다(BE D-19) |
| `isHost` | boolean | 요청한 회원이 파티장인지 |
| `isJoined` | boolean | 요청한 회원이 참가했는지 |

로그인한 회원 누구나 조회한다. 선수 목록·라인업은 들어 있지 않다(`GET /games/{gameId}/players`와 라인업 API를 쓴다).

경기 삭제(`DELETE /games/{gameId}`, BE D-33)는 파티장만, 종료 전(`RECRUITING`·`CONFIRMED`) 경기만 할 수 있는 소프트 삭제(`game.is_deleted`)다. 성공은 204이고, 삭제된 경기는 다른 API에서 `GAME_404_1`로 보이며 경기 목록에서 빠진다. 참가 선수 등 연관 데이터는 BE에 남는다. `GAME_409_4`는 경기 종료(BE PR #73)가 쓴다.

`JoinGameRequest` (`POST /games/{gameId}/players`, BE D-19): `{ "positions": ["MF", "FW"] }`. 필수, 1~4개, 중복 없이, 순서가 우선순위(BE D-13). 이름은 회원 닉네임, 실력은 파티장이 나중에 매긴다. `RECRUITING` 경기만 참가할 수 있고 정원 초과는 막지 않는다.

`JoinGameResponse`: `id`(`gamePlayerId`), `gameId`, `memberId`, `name`, `skillLevel`(`null`), `isSubstitute`, `positions`, `joinedAt`.

`ListGamePlayersResponse` (`GET /games/{gameId}/players`, BE `d7c85db`, BE D-20)

| 필드 | 타입 | 설명 |
|---|---|---|
| `players` | `{ id, memberId, name, skillLevel, rating, isSubstitute, positions, joinedAt }[]` | 참여 순(`joinedAt`, `id` 오름차순). 선수가 없으면 빈 배열 |
| `players[].id` | number | 경기 참가자 ID(`gamePlayerId`) |
| `players[].memberId` | number \| null | 비회원 선수면 `null` |
| `players[].skillLevel` | number \| null | **파티장이 조회할 때만** 값이 있다. 그 경기의 실력, 없으면 회원 실력, 둘 다 없으면 `null`(언랭크)이다(BE D-43, **BE PR #99 미병합**). 파티장이 아니면 항상 `null` |
| `players[].rating` | number \| null | 그 선수의 회원 평점(`GET /members/me`의 `rating`과 같은 값, BE D-42). **파티장과 그 경기 참가자가 조회할 때만** 값이 있다. 그 밖의 회원, 비회원 선수, 평점이 아직 없는 회원, 탈퇴한 회원은 `null`. 경기별 평점은 넣지 않는다 |
| `players[].positions` | string[] | 희망 포지션, 우선순위 순. 없으면 빈 배열 |

`UpdatePlayerRatingsRequest` (`PATCH /games/{gameId}/players/ratings`, BE `723b378`, BE D-41. **2026-12-02 BE PR #99(FOOTY_BE#98, D-43)로 변경 — 이 문서는 PR 브랜치 코드 기준이고 `develop`에 병합되기 전이다**)

| 필드 | 타입 | 규칙 |
|---|---|---|
| `players` | `{ gamePlayerId, skillLevel, rating? }[]` | 필수, 1개 이상. 보낸 선수만 바뀌고 다시 보내면 **실력과 평점을 모두 덮어쓴다**. 같은 선수 중복은 `GAME_400_1` |
| `skillLevel` | number | **필수.** 정수 1~10(없거나 범위 밖이면 `GLOBAL_400_1`). 그 경기의 실력(`game_player.skill_level`)을 덮어쓰고, 그 회원의 회원 실력을 다시 계산한다 |
| `rating` | number | **선택.** 1.0~10.0, 0.5 단위(`GAME_400_5`). **빼고 보내면 그 경기 평점을 지운다** |

- 파티장만, **종료된(`FINISHED`) 경기**에서만 준다(`GAME_409_6`). 파티장 본인은 대상이 아니다(`GAME_400_6`). 비회원 선수에게도 줄 수 있다
- 한 명이라도 잘못되면 아무것도 반영하지 않는다. 저장하면 그 회원들의 회원 평점(`member.rating`)을 바로 다시 계산한다
- 경기 후 입력의 실력은 회원에게 쌓여 다음 경기의 팀 짜기에 쓰인다. 회원 실력은 종료된 경기에서 받은 경기별 실력의 평균(반올림)이고 1경기부터 값이 생긴다. 프로필(`GET /members/me`)에는 내리지 않는다(BE D-43)

`ListPlayerRatingsResponse` (`GET /games/{gameId}/players/ratings`, BE `723b378`, BE D-41, 2026-12-02 `skillLevel` 추가는 **BE PR #99 미병합**)

| 필드 | 타입 | 설명 |
|---|---|---|
| `gameId` | number | |
| `players` | `{ gamePlayerId, memberId, name, skillLevel, rating }[]` | 파티장 본인을 뺀 참가 선수, 참여 순. 포지션은 없다 |
| `players[].skillLevel` | number \| null | 그 경기의 실력, 없으면 회원 실력, 둘 다 없으면 `null`(언랭크). 평가 화면을 미리 채울 수 있다 |
| `players[].memberId` | number \| null | 비회원 선수면 `null` |
| `players[].rating` | number \| null | 이 경기의 경기 후 평점. 아직 주지 않았으면 `null` |

- 파티장만 조회한다. 선수 본인은 경기별 평점을 볼 수 없다. 경기 상태 제한은 없다

`UpdateSkillLevelsRequest` (BE `d7c85db`, BE #19)

| 필드 | 타입 | 규칙 |
|---|---|---|
| `players` | `{ gamePlayerId, skillLevel }[]` | 필수, 1개 이상. 보낸 선수만 바뀐다(전체 교체 아님). 같은 선수 중복은 `GAME_400_1` |
| `skillLevel` | number | 정수 1~10 |

- 파티장만 매긴다. 경기 상태와 관계없이 바꿀 수 있다
- 한 명이라도 이 경기의 선수가 아니면 `GAME_404_2`이고 아무것도 반영하지 않는다

`LineupResponse` (`POST /games/{gameId}/lineups`, BE `37d2efc` 대조, BE D-21·D-22)

| 필드 | 타입 | 설명 |
|---|---|---|
| `lineupId` | number | |
| `version` | number | 처음 짜면 1. 다시 짜기 때 증가 |
| `method` | string | `AI`·`ALGORITHM`·`MANUAL`. 현재 팀 짜기는 `ALGORITHM` |
| `isConfirmed` | boolean | 팀 확정 여부. 만들 때 `false` |
| `teams` | `{ teamId, name, totalSkill, members }[]` | 항상 2팀(`A팀`·`B팀`). `game.teamCount`는 아직 무시(BE D-21 미결정). `totalSkill`은 후보를 뺀 실력 합계 |
| `teams[].members` | `{ gamePlayerId, name, skillLevel, position, isSubstitute }[]` | `position`은 1순위 희망 포지션, 없으면 `FW`. 실력 순으로 앞의 `maxPlayers`명이 선발이고 나머지는 `isSubstitute: true` |

최신 라인업 조회는 로그인 회원 누구나 가능하며, 파티장이 아니면 `totalSkill`·`skillLevel`이 `null`이다. 팀 확정은 파티장만 할 수 있고 `PATCH /games/{gameId}/lineups/confirm`으로 최신 라인업의 `isConfirmed`와 경기 상태를 `CONFIRMED`로 바꾼다. 이 API는 경기 점수·승패를 저장하지 않는다.

팀 확정 취소(`PATCH /games/{gameId}/lineups/confirm/cancel`, BE `723b378`, BE D-40)는 파티장만, 경기가 `CONFIRMED`일 때만 한다(모집 중·종료는 `LINEUP_409_5`). 최신 라인업의 `isConfirmed`를 `false`로, 경기 상태를 `RECRUITING`으로 되돌리고 팀 구성·전술 배치는 그대로 둔다. 응답은 확정과 같은 `LineupResponse`(파티장이라 실력 포함)다. 취소 뒤에는 참가·직접 팀 편성·전술 수정이 다시 열리고 다시 확정할 수 있다. 취소 뒤 새로 참가한 선수는 팀 미배정으로 남는다(D-40 미결정: 배정 방법).

`UpdateLineupTeamsRequest` (`PUT /games/{gameId}/lineups/latest/teams`, BE PR #85 병합 `8703ba7`, BE D-36)

| 필드 | 타입 | 규칙 |
|---|---|---|
| `teams` | `{ teamId, gamePlayerIds }[]` | 필수. **최신 라인업의 모든 팀**을 한 번씩 담는다. 빠지거나 모르는 팀·같은 팀 중복은 `LINEUP_400_3` |
| `teams[].gamePlayerIds` | number[] | 그 팀에 둘 선수의 경기 참가자 ID. 모든 팀의 합집합이 지금 라인업에 배정된 선수와 정확히 같아야 한다(중복 `LINEUP_400_1`, 라인업 밖 선수 `LINEUP_400_2`, 누락 `LINEUP_400_4`). 팀마다 1명 이상(빈 팀 `LINEUP_400_5`) |

- 응답은 `GET /games/{gameId}/lineups/latest`와 같은 `LineupResponse`다. 파티장만 호출하므로 `skillLevel`·`totalSkill`이 들어 있다
- 파티장만, 팀 확정 전(`LINEUP_409_4`)·경기 모집 중(`GAME_409_1`)에만 할 수 있다. 검사 순서: 경기·파티장 → 라인업 → 팀 확정 → 모집 중 → 요청 내용
- **전체 교체**다. 옮긴 선수는 `team_member.team_id`가 바뀌고 좌표(`posX`·`posY`)는 `null`이 된다(전술 배치도를 다시 짜야 한다). 배정 포지션(`position`)·후보 여부(`isSubstitute`)·팀 포메이션·`method`는 그대로다
- `totalSkill`은 BE가 후보를 뺀 선발 실력 합계로 다시 계산한다. 같은 본문을 다시 보내도 결과가 같고 옮기지 않은 선수의 좌표는 지우지 않는다
- 응답의 팀원 순서는 `team_member_id` 순이라, 옮겨 온 선수가 목록 끝이 아니라 원래 배정 순서 자리에 들어간다

`UpdateTacticRequest`(BE `051d972`, BE D-23)

| 필드 | 타입 | 규칙 |
|---|---|---|
| `formation` | string \| null | 20자 이하. 값의 형식은 검사하지 않는다 |
| `placements` | `{ gamePlayerId, posX, posY }[]` | 필수, 최대 11개. **전체 교체**라 목록에 없는 팀원은 배치 해제된다. 같은 선수 중복은 `LINEUP_400_1`, 팀원이 아니면 `LINEUP_400_2` |
| `posX`·`posY` | number | 경기장 크기 대비 **퍼센트 0~100, 소수 2자리**(`DECIMAL(5,2)`). Notion 원래 명세의 0~1이 아니다 |

`TacticResponse`

| 필드 | 타입 | 설명 |
|---|---|---|
| `teamId` | number | |
| `name` | string | `A팀`·`B팀` |
| `formation` | string \| null | 저장 전이면 `null` |
| `members` | `{ gamePlayerId, name, position, isSubstitute, posX, posY }[]` | 팀원 전체(배정 순). 배치 안 된 선수는 `posX`·`posY`가 `null` |

- 조회는 로그인 회원 누구나, 저장은 파티장만 한다. 팀 확정 뒤에는 저장할 수 없다(`LINEUP_409_4`)
- 배치 위치를 옮겨도 `members[].position`(배정 포지션)은 바뀌지 않는다. 후보 선수도 배치할 수 있다(BE D-23 미결정)
- 팀 ID는 팀 짜기 응답(`POST /games/{gameId}/lineups`)이나 최신 라인업 조회(`GET /games/{gameId}/lineups/latest`)로 얻는다

`CreateReportRequest` (`POST /games/{gameId}/reports`, BE `45a362b`, BE D-30)

| 필드 | 타입 | 규칙 |
|---|---|---|
| `reportedMemberId` | number | 필수. 신고할 회원의 `memberId`(`gamePlayerId`가 아니다) |
| `reason` | string | 필수, 하나만. `ABUSE`(욕설·비방)·`VIOLENT_PLAY`(거친 플레이·폭력)·`NO_SHOW`(무단 불참)·`OTHER`(기타) |
| `detail` | string \| null | 선택, 500자 이하(Java `String` 길이 = UTF-16 단위, JS `length`와 같다). 공백만이면 `null`로 저장하고 앞뒤 공백은 그대로 둔다 |

`CreateReportResponse`

| 필드 | 타입 | 설명 |
|---|---|---|
| `id` | number | 신고 ID |
| `gameId`, `reportedMemberId`, `reason`, `detail` | | 요청과 같은 뜻. `detail`은 없으면 `null` |
| `status` | string | `PENDING`·`DONE` 중 하나. 접수하면 `PENDING` |
| `createdAt` | string(`LocalDateTime`) | |

- 신고자와 피신고자가 모두 그 경기에 참가한 **회원**이어야 한다(`game_player.member_id`). 비회원 선수는 신고할 수 없다. 삭제되지 않은 경기면 상태 제한이 없다
- 같은 신고자→피신고자→경기 조합에 `PENDING` 신고가 있으면 `REPORT_409_1`이다. BE는 서비스에서만 확인해 동시에 보낸 요청은 둘 다 저장될 수 있다
- BE 검사 순서: 자기 신고 → 신고자 회원 → 경기 → 피신고자 회원 → 신고자 참가 → 피신고자 참가 → 중복. `MEMBER_404_1`은 신고자·피신고자 어느 쪽이 없거나 탈퇴해도 같은 코드다
- 신고 조회·처리(`DONE`) API, 누적 제재, 경기 상태에 따른 신고 가능 시점은 BE D-30에서 미결정이다

`CreateMvpVoteRequest` (`POST /games/{gameId}/mvp-votes`, BE PR #72)

| 필드 | 타입 | 규칙 |
|---|---|---|
| `gamePlayerId` | number | 필수. 같은 경기 참가 선수 중 본인이 아닌 한 명 |

의견 투표(BE D-35, 원래 D-34): 파티장만 만들고, 파티장과 경기 참가 회원(`game_player.member_id`)만 보고 응답한다. 삭제되지 않은 경기면 상태 제한이 없다.

- `CreatePollRequest`: `{ "title", "options": ["..."], "allowMultiple"?, "deadline"? }`. 제목 1~100자, 선택지 2~10개·각 1~100자·서로 다름(앞뒤 공백 제거 후 검사). `allowMultiple` 생략 시 단일 선택. `deadline`(`LocalDateTime`)은 생략하면 마감 없음, 있으면 현재 이후
- `PollResponse`: `{ id, gameId, title, allowMultiple, deadline, isClosed, createdAt, voterCount, options: [{ id, content, voteCount, voters: [{ memberId, nickname }], isSelected }] }`. `voterCount`는 응답한 회원 수, `voters`는 응답 순, `isSelected`는 요청자의 선택. 투표자 닉네임은 공개다
- `ListPollsResponse`: `{ polls: [{ id, title, allowMultiple, deadline, isClosed, createdAt, voterCount, hasVoted }] }`, 최신순
- 응답(`PUT .../answers`)은 내 응답을 보낸 `optionIds`로 **전부 교체**하고 빈 목록이면 취소한다. 마감(`deadline` 시각 이후)되면 409 `POLL_409_1`. 하나라도 이 투표의 선택지가 아니면 아무것도 반영하지 않는다

`CreateMvpVoteResponse`: `{ id, gameId, gamePlayerId, createdAt }`. 한 회원은 종료된 경기에서 한 번만 투표할 수 있고 수정할 수 없다. 회원이 아닌 선수도 후보가 될 수 있다.

`MyMvpVoteResponse`: `{ gameId, voted, gamePlayerId }`. 로그인 회원 누구나 본인의 투표 여부를 조회할 수 있고, 아직 투표하지 않았으면 `gamePlayerId`는 `null`이다.

`MvpResultResponse`: `{ gameId, requiredCount, votedCount, mvpGamePlayerIds, candidates }`. 결과는 해당 경기에서 이미 투표한 회원만 조회할 수 있다. `requiredCount`는 탈퇴하지 않은 회원 참가 선수 수, `candidates`는 참가 선수 전체를 득표 내림차순·참여 순으로 반환한다. 최다 득표 동점은 모두 MVP이며 투표자별 선택 내용은 공개하지 않는다.

## 에러 코드

| code | HTTP | message |
|---|---|---|
| `GLOBAL_400_1` | 400 | 요청 값이 올바르지 않습니다. |
| `GLOBAL_401_1` | 401 | 인증이 필요합니다. |
| `GLOBAL_404_1` | 404 | 요청한 경로를 찾을 수 없습니다. |
| `GLOBAL_405_1` | 405 | 지원하지 않는 HTTP 메서드입니다. |
| `GLOBAL_415_1` | 415 | 지원하지 않는 Content-Type입니다. |
| `GLOBAL_500_1` | 500 | 서버 오류가 발생했습니다. |
| `AUTH_401_1` | 401 | 로그인 코드가 유효하지 않거나 만료되었습니다. |
| `AUTH_401_2` | 401 | 유효하지 않은 토큰입니다. |
| `AUTH_401_3` | 401 | 만료된 토큰입니다. |
| `AUTH_401_4` | 401 | refresh 토큰이 유효하지 않습니다. 다시 로그인해 주세요. |
| `AUTH_401_5` | 401 | 로그아웃한 토큰입니다. |
| `MEMBER_400_1` | 400 | 닉네임은 앞뒤 공백을 제외하고 2~10자여야 합니다. |
| `MEMBER_400_2` | 400 | 포지션은 GK·DF·MF·FW 중 1~4개를 중복 없이 골라야 합니다. |
| `MEMBER_403_1` | 403 | 온보딩을 마친 뒤 이용할 수 있습니다. |
| `MEMBER_404_1` | 404 | 회원을 찾을 수 없습니다. (회원이 없거나 탈퇴한 경우, BE D-16) |
| `MEMBER_409_1` | 409 | 이미 온보딩을 마친 회원입니다. |
| `MEMBER_409_2` | 409 | 이미 사용 중인 닉네임입니다. (BE PR #69, `develop` 병합 전) |
| `GAME_400_1` | 400 | 같은 선수를 중복해서 보낼 수 없습니다. |
| `GAME_400_3` | 400 | 경기 일시는 현재 이후여야 합니다. |
| `GAME_400_5` | 400 | 평점은 1.0~10.0 사이의 0.5 단위여야 합니다. |
| `GAME_400_6` | 400 | 파티장 본인에게는 평점을 줄 수 없습니다. |
| `GAME_403_1` | 403 | 파티장만 할 수 있습니다. |
| `GAME_404_1` | 404 | 경기를 찾을 수 없습니다. |
| `GAME_404_2` | 404 | 경기 참가자를 찾을 수 없습니다. |
| `GAME_409_1` | 409 | 모집 중인 경기에서만 할 수 있습니다. |
| `GAME_409_2` | 409 | 종료된 경기만 재경기를 만들 수 있습니다. |
| `GAME_409_3` | 409 | 이미 참여한 경기입니다. |
| `GAME_409_5` | 409 | 종료된 경기는 삭제할 수 없습니다. |
| `GAME_409_6` | 409 | 종료된 경기에서만 평점을 줄 수 있습니다. |
| `LINEUP_409_1` | 409 | 이미 팀을 짠 경기입니다. |
| `LINEUP_409_2` | 409 | (삭제 예정: BE PR #99, D-43) 실력 점수가 없는 선수가 있습니다. |
| `LINEUP_400_1` | 400 | 같은 선수를 중복해서 배치할 수 없습니다. |
| `LINEUP_400_2` | 400 | 팀에 속하지 않은 선수는 배치할 수 없습니다. |
| `LINEUP_400_3` | 400 | 요청한 팀이 현재 라인업의 팀과 다릅니다. |
| `LINEUP_400_4` | 400 | 라인업의 모든 선수를 한 팀에 배정해야 합니다. |
| `LINEUP_400_5` | 400 | 팀에는 선수가 1명 이상 있어야 합니다. |
| `LINEUP_404_1` | 404 | 팀을 찾을 수 없습니다. |
| `LINEUP_404_2` | 404 | 아직 팀을 짜지 않은 경기입니다. |
| `LINEUP_409_3` | 409 | 팀을 짜려면 선수가 2명 이상이어야 합니다. |
| `LINEUP_409_4` | 409 | 확정된 팀은 수정할 수 없습니다. |
| `LINEUP_409_5` | 409 | 팀이 확정된 경기만 확정을 취소할 수 있습니다. |
| `REPORT_400_1` | 400 | 자기 자신은 신고할 수 없습니다. |
| `REPORT_403_1` | 403 | 경기에 참가한 회원만 신고할 수 있습니다. |
| `REPORT_409_1` | 409 | 이미 접수되어 처리 중인 신고입니다. |
| `BALANCE_400_1` | 400 | 같은 사유를 중복해서 보낼 수 없습니다. |
| `BALANCE_403_1` | 403 | 경기에 참가한 회원만 밸런스를 평가할 수 있습니다. |
| `BALANCE_403_2` | 403 | 파티장과 경기 참가자만 밸런스 결과를 조회할 수 있습니다. |
| `BALANCE_409_1` | 409 | 종료된 경기만 밸런스를 평가할 수 있습니다. |
| `BALANCE_409_2` | 409 | 이미 밸런스를 평가한 경기입니다. |
| `MVP_400_1` | 400 | 자기 자신에게는 MVP 투표를 할 수 없습니다. |
| `MVP_403_1` | 403 | 경기에 참가한 회원만 MVP 투표를 할 수 있습니다. |
| `MVP_403_2` | 403 | MVP 투표를 한 회원만 결과를 조회할 수 있습니다. |
| `MVP_409_1` | 409 | 종료된 경기만 MVP 투표를 할 수 있습니다. |
| `MVP_409_2` | 409 | 이미 MVP 투표를 한 경기입니다. |
| `POLL_400_1` | 400 | 선택지는 2~10개이고 서로 달라야 합니다. |
| `POLL_400_2` | 400 | 마감 일시는 현재 이후여야 합니다. |
| `POLL_400_3` | 400 | 하나만 고를 수 있는 투표입니다. |
| `POLL_400_4` | 400 | 같은 선택지를 중복해서 보낼 수 없습니다. |
| `POLL_403_1` | 403 | 경기 참가자만 투표할 수 있습니다. |
| `POLL_404_1` | 404 | 투표를 찾을 수 없습니다. |
| `POLL_404_2` | 404 | 이 투표의 선택지가 아닙니다. |
| `POLL_409_1` | 409 | 마감된 투표입니다. |
| `POLL_409_2` | 409 | 동시에 다른 응답이 처리되었습니다. 다시 시도해 주세요. |

- 경기 생성 검증용으로 먼저 공유된 번호가 있었다면 바뀌었다: 최대 인원 `GAME_400_1` → `GAME_400_2`, 팀 수 `GAME_400_2` → `GAME_400_4`. `GAME_400_1`은 실력 매기기의 선수 중복에만 쓴다(BE PR #35 안내)
- 화면에는 BE `message`를 그대로 보여주지 않고 FE가 `code`별 문구를 정한다(FD-04). 분기는 `code`로 한다

## BE 결정과 `develop` 코드의 차이

2026-10-28 BE PR #35(`0a6c46f`)로 BE 이슈 #11·#12·#22·#23의 코드가 `develop`에 복구되어, FC-08에서 보고한 차이는 없다. 쌓은 PR은 병합 커밋이 `develop`의 조상인지 아래 방법으로 확인한다.

**BE에 병합되지 않은 API**: 없다(2026-11-27 `723b378` 기준). 팀 직접 편성 API(`PUT /games/{gameId}/lineups/latest/teams`, BE 이슈 #82)와 `LINEUP_400_3`~`LINEUP_400_5`는 BE PR #85(`8703ba7`)로 병합됐다(FD-22).

## 다시 확인하는 방법

```bash
# FOOTY_BE 로컬 사본이 있으면(경로는 각자 다름)
git -C ../FOOTY_BE fetch origin
git -C ../FOOTY_BE log -1 --format='%h %cs %s' origin/develop
git -C ../FOOTY_BE diff --stat 0a6c46f origin/develop -- src/main/java
git -C ../FOOTY_BE grep -n -E "@(Get|Post|Put|Patch|Delete|Request)Mapping" origin/develop -- src/main/java
git -C ../FOOTY_BE grep -n -E '"[A-Z]+_[0-9]+_[0-9]+"' origin/develop -- src/main/java

# 쌓은 PR이 develop에 들어갔는지(병합 커밋이 develop의 조상인지)
gh pr view {PR번호} -R team-Gaeddong/FOOTY_BE --json baseRefName,mergeCommit

# 로컬 사본이 없으면 GitHub에서 파일 단위로
gh api -H "Accept: application/vnd.github.raw" "repos/team-Gaeddong/FOOTY_BE/contents/{경로}?ref=develop"
```

BE에 새 API가 생기거나 위 내용과 다르면 이 문서를 고치고 기준 커밋을 갱신한다. 이 문서만 고치는 변경도 이슈·PR 규칙을 따른다.
