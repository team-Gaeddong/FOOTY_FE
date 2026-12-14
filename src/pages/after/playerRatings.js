// 경기 후 선수 평가(파티장) 화면의 계산. BE D-41·D-43(FOOTY_BE#98): 종료된 경기에서만 저장하고,
// 선수마다 실력(skillLevel, 1~10 정수)은 필수, 평점(rating, 1.0~10.0, 0.5 단위)은 선택이다.
// 저장하면 그 경기의 실력과 평점을 모두 덮어쓰고, rating을 빼고 보내면 그 경기의 평점이 지워진다.
// 실력이 없는 선수는 "언랭크"(null)이고 팀 짜기를 막지 않는다. 경기 후 실력은 회원에게 쌓여 다음 경기에서 쓰인다.
// ApiError(api/client.js)는 import.meta.env를 읽어 node:test에서 불러올 수 없어, status가 숫자인지로 API 오류를 가린다.
import { SKILL_MAX, SKILL_MIN } from '../players/skillLevels.js'

export const RATING_MIN = 1
export const RATING_MAX = 10
// 아직 평점이 없는 선수에서 "+"를 누르면 이 값부터 시작한다(선수 관리의 실력 시작값 5와 맞춤).
export const RATING_START = 5

const NETWORK_ERROR = '서버에 연결할 수 없습니다. 잠시 후 다시 시도해 주세요.'
const isApiError = (error) => typeof error?.status === 'number'

// BE BigDecimal은 JSON 숫자로 온다. 숫자가 아니면 null(아직 안 줌)로 본다.
function toRating(value) {
  if (value === null || value === undefined || value === '') return null
  const number = Number(value)
  return Number.isFinite(number) ? number : null
}

// 실력은 1~10 정수만 받는다. 아니면 null(언랭크)이다.
function toSkill(value) {
  if (value === null || value === undefined || value === '') return null
  const number = Number(value)
  return Number.isInteger(number) && number >= SKILL_MIN && number <= SKILL_MAX ? number : null
}

// 0.5 단위 이동. 소수 오차가 생기지 않게 2배 정수로 계산한다.
// 평점이 없을 때 "−"는 아무것도 하지 않고(null), 1.0에서 "−"를 누르면 평점을 지운다(선택 값이라 비울 수 있다).
export function stepRating(current, delta) {
  if (current === null || current === undefined) return delta > 0 ? RATING_START : null
  if (delta < 0 && current <= RATING_MIN) return null
  const halves = Math.round(current * 2) + Math.sign(delta)
  return Math.min(RATING_MAX * 2, Math.max(RATING_MIN * 2, halves)) / 2
}

// 실력 1점 이동. 실력은 필수라 비울 수 없고, 값이 없을 때 "+"는 5부터 시작한다.
export function stepSkillLevel(current, delta) {
  if (current === null || current === undefined) return delta > 0 ? RATING_START : null
  return Math.min(SKILL_MAX, Math.max(SKILL_MIN, current + Math.sign(delta)))
}

// 화면 표시: 7.5 → "7.5", 6 → "6.0", 없음 → "–"
export function formatRating(value) {
  return value === null || value === undefined ? '–' : value.toFixed(1)
}

// BE가 받는 값인지(1.0~10.0, 0.5 단위)
export function isValidRating(value) {
  return typeof value === 'number' && value >= RATING_MIN && value <= RATING_MAX && Number.isInteger(value * 2)
}

// 화면의 선수 줄. 참가 선수 목록(GET /games/{id}/players: 포지션·파티장 포함)을 참여 순 그대로 쓰고,
// 평가 목록(GET /games/{id}/players/ratings: 파티장을 뺀 평가 대상)의 값을 붙인다.
// 평가 목록의 skillLevel은 그 경기의 실력, 없으면 회원 실력, 둘 다 없으면 null(언랭크)이다(D-43).
// 참가 선수 목록을 못 받았으면 평가 목록만으로 줄을 만든다(포지션 없이).
// 반환: [{ id, name, memberId, positions, isHost, ratable, skill, rating }]
export function buildRatingRows({ ratings, players, hostId }) {
  const saved = new Map(
    ratings.map((player) => [player.gamePlayerId, { skill: toSkill(player.skillLevel), rating: toRating(player.rating) }]),
  )
  if (!players) {
    return ratings.map((player) => ({
      id: player.gamePlayerId,
      name: player.name,
      memberId: player.memberId ?? null,
      positions: [],
      isHost: false,
      ratable: true,
      skill: saved.get(player.gamePlayerId).skill,
      rating: saved.get(player.gamePlayerId).rating,
    }))
  }
  return players.map((player) => ({
    id: player.id,
    name: player.name,
    memberId: player.memberId ?? null,
    positions: player.positions ?? [],
    isHost: player.memberId !== null && player.memberId !== undefined && player.memberId === hostId,
    ratable: saved.has(player.id),
    skill: saved.get(player.id)?.skill ?? null,
    rating: saved.get(player.id)?.rating ?? null,
  }))
}

// drafts는 화면에서 고친 값만 담는다({ skill: { [gamePlayerId]: 실력 }, rating: { [gamePlayerId]: 평점 | null } }).
// 평점 draft가 null이면 "평점을 지웠다"는 뜻이라 키가 있는지로 구분한다. 없으면 저장된 값을 쓴다.
export const NO_DRAFTS = { skill: {}, rating: {} }

export function effectiveSkill(row, drafts) {
  return row.id in drafts.skill ? drafts.skill[row.id] : row.skill
}

export function effectiveRating(row, drafts) {
  return row.id in drafts.rating ? drafts.rating[row.id] : row.rating
}

// 저장된 값과 다른 선수. 파티장 줄(평가 대상이 아님)은 고쳐도 포함하지 않는다.
export function changedRows(rows, drafts) {
  return rows.filter(
    (row) =>
      row.ratable &&
      (effectiveSkill(row, drafts) !== row.skill || effectiveRating(row, drafts) !== row.rating),
  )
}

// 저장 요청을 만든다. BE는 보낸 선수의 실력·평점을 모두 덮어쓰므로 바뀐 선수는 지금 보이는 실력과 평점을 함께 보낸다.
// 실력이 없는 선수(언랭크)는 보낼 수 없다(skillLevel 필수). missing은 그런 선수 줄이다.
// 평점이 없으면 rating을 빼서 보낸다(그 경기 평점을 지운다).
// 반환: { players: [{ gamePlayerId, skillLevel, rating? }], missing: row[] }
export function evaluationRequest(rows, drafts) {
  const players = []
  const missing = []
  for (const row of changedRows(rows, drafts)) {
    const skill = effectiveSkill(row, drafts)
    const rating = effectiveRating(row, drafts)
    if (skill === null) {
      missing.push(row)
      continue
    }
    players.push(rating === null ? { gamePlayerId: row.id, skillLevel: skill } : { gamePlayerId: row.id, skillLevel: skill, rating })
  }
  return { players, missing }
}

// 입력 현황: 평가 대상 중 실력이 있는 선수 수(필수)와 평점이 있는 선수 수(선택)
export function ratingProgress(rows, drafts) {
  const ratable = rows.filter((row) => row.ratable)
  const skilled = ratable.filter((row) => effectiveSkill(row, drafts) !== null).length
  const rated = ratable.filter((row) => effectiveRating(row, drafts) !== null).length
  return { skilled, rated, total: ratable.length, ratio: ratable.length > 0 ? skilled / ratable.length : 0 }
}

// 저장에 성공한 값을 줄에 반영한다(보낸 선수는 실력·평점이 모두 덮어써진다).
export function applyEvaluations(rows, saved) {
  const values = new Map(saved.map(({ gamePlayerId, skillLevel, rating }) => [gamePlayerId, { skill: skillLevel, rating: rating ?? null }]))
  return rows.map((row) => (values.has(row.id) ? { ...row, ...values.get(row.id) } : row))
}

// 불러오기 실패 안내. 파티장이 아니면(GAME_403_1) 화면이 따로 막는다.
export function ratingsLoadMessage(error) {
  if (!isApiError(error)) return '선수 평가를 불러오지 못했습니다.'
  if (error.status === 0) return NETWORK_ERROR
  if (error.code === 'MEMBER_403_1') return '온보딩을 마친 뒤 볼 수 있어요.'
  if (error.status === 401) return '로그인이 필요합니다. 다시 로그인해 주세요.'
  return '선수 평가를 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.'
}

// 저장 실패 안내. lock: 다시 저장해도 안 되는 경우라 입력을 막는다. reload: 목록을 다시 불러와야 한다.
// 분기는 status·code로 하고 BE message는 쓰지 않는다(FD-04).
export function ratingsSaveError(error) {
  if (!isApiError(error)) return { message: '평가를 저장하지 못했습니다. 다시 시도해 주세요.' }
  if (error.status === 0) return { message: NETWORK_ERROR }
  if (error.code === 'GAME_400_5') return { message: '평점은 1.0~10.0 사이에서 0.5 단위로 줄 수 있어요.' }
  if (error.code === 'GAME_400_6') return { message: '파티장 본인은 평가 대상이 아니에요.' }
  if (error.code === 'GAME_400_1' || error.code === 'GLOBAL_400_1') {
    return { message: '저장 요청이 올바르지 않아요. 실력은 1~10 사이로 입력하고, 목록을 다시 불러와 주세요.', reload: true }
  }
  if (error.code === 'GAME_403_1') return { message: '파티장만 평가할 수 있어요.', lock: true }
  if (error.code === 'GAME_404_1') return { message: '경기가 없거나 삭제됐어요.', lock: true }
  if (error.code === 'GAME_404_2') {
    return { message: '이 경기 선수가 아닌 사람이 있어요. 목록을 다시 불러와 주세요.', reload: true }
  }
  if (error.code === 'GAME_409_6') return { message: '종료된 경기에서만 평가할 수 있어요.', lock: true }
  if (error.code === 'MEMBER_403_1') return { message: '온보딩을 마친 뒤 저장할 수 있어요.' }
  if (error.status === 401) return { message: '로그인이 필요합니다. 다시 로그인해 주세요.' }
  return { message: '평가를 저장하지 못했습니다. 잠시 후 다시 시도해 주세요.' }
}

// 실력이 없는 선수가 있어 저장을 막을 때의 안내
export function missingSkillMessage(missing) {
  const names = missing.map((row) => row.name)
  const shown = names.slice(0, 3).join(', ')
  return `실력을 입력해 주세요. 실력은 필수예요. (${shown}${names.length > 3 ? ` 외 ${names.length - 3}명` : ''})`
}
