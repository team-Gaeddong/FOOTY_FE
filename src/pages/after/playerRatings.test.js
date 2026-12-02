import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  NO_DRAFTS,
  applyEvaluations,
  buildRatingRows,
  changedRows,
  effectiveRating,
  effectiveSkill,
  evaluationRequest,
  formatRating,
  isValidRating,
  missingSkillMessage,
  ratingProgress,
  ratingsLoadMessage,
  ratingsSaveError,
  stepRating,
  stepSkillLevel,
} from './playerRatings.js'

test('평점은 0.5 단위로 움직이고 1.0~10.0 밖으로 나가지 않는다', () => {
  assert.equal(stepRating(7, 1), 7.5)
  assert.equal(stepRating(7.5, -1), 7)
  assert.equal(stepRating(10, 1), 10)
  // 소수 오차 없이 이어서 움직인다
  let value = 1
  for (let i = 0; i < 18; i += 1) value = stepRating(value, 1)
  assert.equal(value, 10)
})

test('평점은 선택이라 1.0에서 "−"를 누르면 지워진다', () => {
  assert.equal(stepRating(1, -1), null)
  assert.equal(stepRating(1.5, -1), 1)
})

test('평점이 없을 때 +는 5.0부터, −는 아무것도 하지 않는다', () => {
  assert.equal(stepRating(null, 1), 5)
  assert.equal(stepRating(null, -1), null)
})

test('실력은 1점씩 움직이고 1~10 밖으로 나가지 않으며 비울 수 없다', () => {
  assert.equal(stepSkillLevel(7, 1), 8)
  assert.equal(stepSkillLevel(7, -1), 6)
  assert.equal(stepSkillLevel(10, 1), 10)
  assert.equal(stepSkillLevel(1, -1), 1)
  // 값이 없을 때 +는 5부터, −는 아무것도 하지 않는다
  assert.equal(stepSkillLevel(null, 1), 5)
  assert.equal(stepSkillLevel(null, -1), null)
})

test('평점은 소수 첫째 자리로, 없으면 "–"로 보여 준다', () => {
  assert.equal(formatRating(6), '6.0')
  assert.equal(formatRating(7.5), '7.5')
  assert.equal(formatRating(null), '–')
})

test('BE가 받는 평점인지 확인한다(1.0~10.0, 0.5 단위)', () => {
  assert.equal(isValidRating(1), true)
  assert.equal(isValidRating(9.5), true)
  assert.equal(isValidRating(0.5), false)
  assert.equal(isValidRating(10.5), false)
  assert.equal(isValidRating(7.25), false)
})

const players = [
  { id: 1, memberId: 10, name: '파티장', positions: ['MF'] },
  { id: 2, memberId: 11, name: '철벽', positions: ['DF'] },
  { id: 3, memberId: null, name: '게스트', positions: [] },
  { id: 4, memberId: 12, name: '새내기', positions: ['FW'] },
]
const ratings = [
  { gamePlayerId: 2, memberId: 11, name: '철벽', skillLevel: 6, rating: 7.5 },
  { gamePlayerId: 3, memberId: null, name: '게스트', skillLevel: 5, rating: null },
  { gamePlayerId: 4, memberId: 12, name: '새내기', skillLevel: null, rating: null },
]

test('참가 선수 목록 순서대로 줄을 만들고, 파티장은 평가 대상이 아니다', () => {
  const rows = buildRatingRows({ ratings, players, hostId: 10 })
  assert.deepEqual(rows.map((row) => [row.id, row.isHost, row.ratable, row.skill, row.rating]), [
    [1, true, false, null, null],
    [2, false, true, 6, 7.5],
    [3, false, true, 5, null],
    [4, false, true, null, null],
  ])
  assert.deepEqual(rows[1].positions, ['DF'])
})

test('범위 밖이거나 정수가 아닌 실력은 언랭크로 본다', () => {
  const rows = buildRatingRows({
    ratings: [
      { gamePlayerId: 2, name: 'a', skillLevel: 0, rating: null },
      { gamePlayerId: 3, name: 'b', skillLevel: 11, rating: null },
      { gamePlayerId: 4, name: 'c', skillLevel: 5.5, rating: null },
    ],
    players,
    hostId: 10,
  })
  assert.deepEqual(rows.filter((row) => row.ratable).map((row) => row.skill), [null, null, null])
})

test('참가 선수 목록을 못 받으면 평가 목록만으로 줄을 만든다', () => {
  const rows = buildRatingRows({ ratings, players: null, hostId: 10 })
  assert.deepEqual(rows.map((row) => [row.id, row.ratable, row.positions.length, row.skill]), [
    [2, true, 0, 6],
    [3, true, 0, 5],
    [4, true, 0, null],
  ])
})

test('고친 값(drafts)이 있으면 그것을, 없으면 저장된 값을 보여 준다', () => {
  const [, steady] = buildRatingRows({ ratings, players, hostId: 10 })
  assert.equal(effectiveSkill(steady, NO_DRAFTS), 6)
  assert.equal(effectiveSkill(steady, { skill: { 2: 8 }, rating: {} }), 8)
  assert.equal(effectiveRating(steady, NO_DRAFTS), 7.5)
  // 평점 draft가 null이면 "평점을 지웠다"는 뜻이다
  assert.equal(effectiveRating(steady, { skill: {}, rating: { 2: null } }), null)
})

test('바꾼 선수만 보내고, 바뀐 선수는 지금 보이는 실력과 평점을 함께 보낸다', () => {
  const rows = buildRatingRows({ ratings, players, hostId: 10 })
  // 2번은 평점만 바꿨다. BE가 둘 다 덮어쓰므로 실력도 같이 보낸다
  const drafts = { skill: {}, rating: { 2: 8 } }
  assert.deepEqual(evaluationRequest(rows, drafts).players, [{ gamePlayerId: 2, skillLevel: 6, rating: 8 }])
  // 바꾼 게 없으면 보낼 것이 없다
  assert.deepEqual(evaluationRequest(rows, NO_DRAFTS), { players: [], missing: [] })
})

test('평점을 지운 선수는 rating을 빼고 보낸다', () => {
  const rows = buildRatingRows({ ratings, players, hostId: 10 })
  const request = evaluationRequest(rows, { skill: {}, rating: { 2: null } })
  assert.deepEqual(request.players, [{ gamePlayerId: 2, skillLevel: 6 }])
  assert.equal('rating' in request.players[0], false)
})

test('실력만 입력하고 평점은 비워 둘 수 있다(평점은 선택)', () => {
  const rows = buildRatingRows({ ratings, players, hostId: 10 })
  const request = evaluationRequest(rows, { skill: { 4: 7 }, rating: {} })
  assert.deepEqual(request.players, [{ gamePlayerId: 4, skillLevel: 7 }])
  assert.deepEqual(request.missing, [])
})

test('실력이 없는 선수는 평점만 입력해도 보낼 수 없다(실력은 필수)', () => {
  const rows = buildRatingRows({ ratings, players, hostId: 10 })
  const request = evaluationRequest(rows, { skill: {}, rating: { 4: 8 } })
  assert.deepEqual(request.players, [])
  assert.deepEqual(request.missing.map((row) => row.id), [4])
})

test('파티장 줄은 고쳐도 보내지 않는다', () => {
  const rows = buildRatingRows({ ratings, players, hostId: 10 })
  assert.deepEqual(changedRows(rows, { skill: { 1: 9 }, rating: { 1: 8 } }), [])
})

test('입력 현황은 평가 대상만 세고, 실력(필수)과 평점(선택)을 따로 센다', () => {
  const rows = buildRatingRows({ ratings, players, hostId: 10 })
  assert.deepEqual(ratingProgress(rows, NO_DRAFTS), { skilled: 2, rated: 1, total: 3, ratio: 2 / 3 })
  const drafts = { skill: { 4: 7 }, rating: { 3: 6 } }
  assert.deepEqual(ratingProgress(rows, drafts), { skilled: 3, rated: 2, total: 3, ratio: 1 })
})

test('저장에 성공하면 보낸 선수의 실력·평점이 모두 덮어써진다', () => {
  const rows = buildRatingRows({ ratings, players, hostId: 10 })
  const saved = applyEvaluations(rows, [
    { gamePlayerId: 2, skillLevel: 7 },
    { gamePlayerId: 4, skillLevel: 5, rating: 6.5 },
  ])
  // 2번은 rating을 빼고 보냈으니 평점이 지워진다
  assert.deepEqual([saved[1].skill, saved[1].rating], [7, null])
  assert.deepEqual([saved[3].skill, saved[3].rating], [5, 6.5])
  // 보내지 않은 선수는 그대로다
  assert.deepEqual([saved[2].skill, saved[2].rating], [5, null])
})

test('실력이 없어 막을 때 안내에 선수 이름을 보여 준다', () => {
  const message = missingSkillMessage([{ name: '가' }, { name: '나' }])
  assert.match(message, /실력을 입력해 주세요/)
  assert.match(message, /가, 나/)
  assert.match(missingSkillMessage([{ name: 'a' }, { name: 'b' }, { name: 'c' }, { name: 'd' }]), /a, b, c 외 1명/)
})

test('저장 실패는 code로 고르고 다시 해도 안 되는 경우는 잠근다', () => {
  assert.match(ratingsSaveError({ status: 400, code: 'GAME_400_5' }).message, /0.5 단위/)
  assert.match(ratingsSaveError({ status: 400, code: 'GAME_400_6' }).message, /파티장 본인/)
  assert.equal(ratingsSaveError({ status: 400, code: 'GLOBAL_400_1' }).reload, true)
  assert.equal(ratingsSaveError({ status: 409, code: 'GAME_409_6' }).lock, true)
  assert.equal(ratingsSaveError({ status: 403, code: 'GAME_403_1' }).lock, true)
  assert.equal(ratingsSaveError({ status: 404, code: 'GAME_404_2' }).reload, true)
  assert.match(ratingsSaveError({ status: 0 }).message, /서버에 연결할 수 없습니다/)
  assert.match(ratingsSaveError(new Error('x')).message, /저장하지 못했습니다/)
})

test('불러오기 실패 안내', () => {
  assert.match(ratingsLoadMessage({ status: 0 }), /서버에 연결할 수 없습니다/)
  assert.match(ratingsLoadMessage({ status: 500 }), /선수 평가를 불러오지 못했습니다/)
})
