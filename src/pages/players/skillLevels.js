// BE UpdateSkillLevelsRequest: 정수 1~10(BE #19)
export const SKILL_MIN = 1
export const SKILL_MAX = 10
export const SKILL_OPTIONS = Array.from({ length: SKILL_MAX - SKILL_MIN + 1 }, (_, i) => SKILL_MIN + i)

// drafts는 화면에서 고친 값만 담는다({ [gamePlayerId]: skillLevel }). 없으면 저장된 값을 쓴다.
export function effectiveSkill(player, drafts) {
  return drafts[player.id] ?? player.skillLevel
}

// 저장된 값과 다른 선수만 보낸다. BE는 보낸 선수만 바꾼다.
export function changedSkillLevels(players, drafts) {
  return players
    .filter((player) => drafts[player.id] !== undefined && drafts[player.id] !== player.skillLevel)
    .map((player) => ({ gamePlayerId: player.id, skillLevel: drafts[player.id] }))
}

export function countUnrated(players, drafts) {
  return players.filter((player) => effectiveSkill(player, drafts) === null).length
}

// 저장에 성공한 값을 목록에 반영한다.
export function applySkillLevels(players, saved) {
  const levels = new Map(saved.map(({ gamePlayerId, skillLevel }) => [gamePlayerId, skillLevel]))
  return players.map((player) =>
    levels.has(player.id) ? { ...player, skillLevel: levels.get(player.id) } : player,
  )
}

// 회원 평점(경기 후 평점의 평균, BE D-38·D-42)을 실력 점수 후보로 바꾼다. 평점은 1.0~10.0의 소수이고
// 실력은 1~10 정수라서 반올림한다(7.5 → 8). 평점이 없으면(null·빈 값·숫자 아님, 평점을 받은 경기가 2개 미만)
// null이다. 범위를 벗어난 값은 1~10으로 맞춘다.
export function skillFromRating(rating) {
  if (rating === null || rating === undefined || rating === '') return null
  const value = Number(rating)
  if (!Number.isFinite(value)) return null
  return Math.min(SKILL_MAX, Math.max(SKILL_MIN, Math.round(value)))
}

// "평점으로 채우기": 아직 실력이 없는(저장된 값도 고친 값도 없는) 회원 선수에게만 평점에서 나온 값을 채운다.
// 이미 입력했거나 평점이 없는 선수는 건드리지 않는다. 반환: 채울 값만 담은 { [gamePlayerId]: skillLevel }
// (화면의 drafts에 합치면 된다). 저장은 하지 않는다.
export function ratingFills(players, drafts) {
  const fills = {}
  for (const player of players) {
    if (effectiveSkill(player, drafts) !== null) continue
    if (player.memberId === null || player.memberId === undefined) continue
    const level = skillFromRating(player.rating)
    if (level !== null) fills[player.id] = level
  }
  return fills
}
