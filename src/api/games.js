import { request } from './client.js'

export function createGame({ title, playDate, location, maxPlayers, teamCount }) {
  return request('/games', {
    method: 'POST',
    body: { title, playDate, location, maxPlayers, teamCount },
  })
}

// BE D-34: 파티장만, 팀이 확정된(CONFIRMED) 경기만 종료한다. 되돌릴 수 없다. 성공 200은 종료 후의 경기 상세(GET /games/{id}와 같은 형식).
// 실패 code는 GAME_403_1(파티장 아님), GAME_404_1, GAME_409_4(팀 확정 경기가 아님·이미 종료)다.
export function finishGame(gameId) {
  return request(`/games/${gameId}/finish`, { method: 'PATCH' })
}

// from·to는 경기 날짜(yyyy-MM-dd)이고 둘 다 그 날을 포함한다. status는 배열, role은 'host' | 'joined'(BE D-37).
export function listGames({ page = 0, size = 20, from, to, status, role } = {}) {
  const params = new URLSearchParams({ page: String(page), size: String(size) })
  if (from) params.set('from', from)
  if (to) params.set('to', to)
  if (status?.length) params.set('status', status.join(','))
  if (role) params.set('role', role)
  return request(`/games?${params}`)
}

// 경기 목록을 size 100으로 마지막 페이지까지 한 페이지씩 돌려준다. BE에 "내 경기" 필터가 없어
// 파티장 확인·내 경기 모으기처럼 FE가 목록을 훑을 때 쓴다. maxPages로 상한을 둘 수 있다(기본은 끝까지).
export async function* listGamePages({ maxPages = Infinity, ...filters } = {}) {
  for (let page = 0; page < maxPages; page += 1) {
    const data = await listGames({ page, size: 100, ...filters })
    yield data
    if (page + 1 >= data.totalPages) return
  }
}

// 날짜 범위의 경기를 마지막 쪽까지 모아 한 배열로 준다. 범위를 줘도 쪽 규칙은 그대로(size 최대 100)라
// totalElements가 100을 넘으면 다음 쪽을 더 받는다(BE D-37).
export async function listGamesInRange({ from, to }) {
  const games = []
  for await (const data of listGamePages({ from, to })) games.push(...data.games)
  return games
}

export function rematchGame(gameId, playDate) {
  return request(`/games/${gameId}/rematch`, {
    method: 'POST',
    body: { playDate },
  })
}

// 참여 순 목록. skillLevel은 파티장이 볼 때만 값이 있다(BE D-20).
export function listGamePlayers(gameId) {
  return request(`/games/${gameId}/players`)
}

// 경기 후 평가(BE D-41·D-43). 파티장만 조회한다. 파티장 본인을 뺀 참가 선수를 참여 순으로,
// { gameId, players: [{ gamePlayerId, memberId, name, skillLevel, rating }] }.
// skillLevel은 그 경기의 실력, 없으면 회원 실력, 둘 다 없으면 null(언랭크). 아직 주지 않은 평점은 null.
export function listPlayerRatings(gameId) {
  return request(`/games/${gameId}/players/ratings`)
}

// 파티장만, 종료된 경기에서만(GAME_409_6). players는 [{ gamePlayerId, skillLevel, rating? }]이다.
// skillLevel(1~10 정수)은 필수, rating(1.0~10.0, 0.5 단위)은 선택이고 빼고 보내면 그 경기 평점이 지워진다.
// 보낸 선수만 바뀌며 다시 보내면 실력과 평점을 모두 덮어쓴다. 성공은 204. 한 명이라도 잘못되면 아무것도 반영되지 않는다.
export function updatePlayerRatings(gameId, players) {
  return request(`/games/${gameId}/players/ratings`, {
    method: 'PATCH',
    body: { players },
  })
}

// 파티장만. 보낸 선수만 바뀌고 성공은 204. 한 명이라도 이 경기 선수가 아니면 아무것도 반영되지 않는다(GAME_404_2).
export function updateSkillLevels(gameId, players) {
  return request(`/games/${gameId}/players/skill-levels`, {
    method: 'PATCH',
    body: { players },
  })
}

// 파티장만, 모집 중인 경기에서만. positions는 1~4개, 순서가 우선순위이고 전부 교체된다(BE D-13). 성공은 204.
// 이 경기 선수가 아니면 404 GAME_404_2, 모집 중이 아니면 409 GAME_409_1.
export function updatePlayerPositions(gameId, gamePlayerId, positions) {
  return request(`/games/${gameId}/players/${gamePlayerId}/positions`, {
    method: 'PUT',
    body: { positions },
  })
}

// 로그인한 회원 누구나. isHost·isJoined는 요청자 기준, playerCount는 후보 포함(BE D-25).
// 선수 목록·라인업은 들어 있지 않다. 없거나 삭제된 경기는 404 GAME_404_1.
export function getGame(gameId) {
  return request(`/games/${gameId}`)
}

// 파티장만, 종료 전(모집 중·팀 확정) 경기만 소프트 삭제한다(BE D-33). 성공은 204.
// 파티장이 아니면 403 GAME_403_1, 없거나 이미 삭제됐으면 404 GAME_404_1, 종료된 경기면 409 GAME_409_5.
export function deleteGame(gameId) {
  return request(`/games/${gameId}`, { method: 'DELETE' })
}

// 회원 본인이 참가한다. positions는 1~4개, 순서가 우선순위(BE D-13·D-19). 성공은 201.
// 모집 중이 아니면 409 GAME_409_1, 이미 참가했으면 409 GAME_409_3.
export function joinGame(gameId, positions) {
  return request(`/games/${gameId}/players`, {
    method: 'POST',
    body: { positions },
  })
}
