import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  SKILL_OPTIONS,
  applySkillLevels,
  changedSkillLevels,
  countUnrated,
  effectiveSkill,
  ratingFills,
  skillFromRating,
} from './skillLevels.js'

const players = [
  { id: 1, name: '가', skillLevel: 5 },
  { id: 2, name: '나', skillLevel: null },
  { id: 3, name: '다', skillLevel: 8 },
]

test('실력 선택지는 1부터 10까지', () => {
  assert.deepEqual(SKILL_OPTIONS, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10])
})

test('고친 값이 있으면 그 값을, 없으면 저장된 값을 쓴다', () => {
  assert.equal(effectiveSkill(players[0], { 1: 7 }), 7)
  assert.equal(effectiveSkill(players[0], {}), 5)
  assert.equal(effectiveSkill(players[1], {}), null)
})

test('저장된 값과 다른 선수만 요청에 담는다', () => {
  assert.deepEqual(changedSkillLevels(players, { 1: 5, 2: 3, 3: 9 }), [
    { gamePlayerId: 2, skillLevel: 3 },
    { gamePlayerId: 3, skillLevel: 9 },
  ])
  assert.deepEqual(changedSkillLevels(players, {}), [])
  assert.deepEqual(changedSkillLevels(players, { 1: 5 }), [])
})

test('목록에 없는 선수의 고친 값은 보내지 않는다', () => {
  assert.deepEqual(changedSkillLevels(players, { 99: 4 }), [])
})

test('고친 값을 반영해 미입력 선수 수를 센다', () => {
  assert.equal(countUnrated(players, {}), 1)
  assert.equal(countUnrated(players, { 2: 6 }), 0)
})

test('저장한 값만 목록에 반영한다', () => {
  const next = applySkillLevels(players, [{ gamePlayerId: 2, skillLevel: 4 }])
  assert.deepEqual(next.map((player) => player.skillLevel), [5, 4, 8])
  assert.equal(next[0], players[0])
})

test('평점은 반올림해서 1~10 정수 실력 후보로 바꾼다', () => {
  assert.equal(skillFromRating('7.25'), 7)
  assert.equal(skillFromRating('7.5'), 8)
  assert.equal(skillFromRating(6.49), 6)
  assert.equal(skillFromRating('10.00'), 10)
  assert.equal(skillFromRating('1.00'), 1)
})

test('평점이 없거나 숫자가 아니면 후보가 없다', () => {
  assert.equal(skillFromRating(null), null)
  assert.equal(skillFromRating(undefined), null)
  assert.equal(skillFromRating(''), null)
  assert.equal(skillFromRating('abc'), null)
})

test('범위를 벗어난 평점은 1~10으로 맞춘다', () => {
  assert.equal(skillFromRating(0.2), 1)
  assert.equal(skillFromRating(12), 10)
})

const rated = [
  { id: 1, memberId: 11, skillLevel: null, rating: '7.25' },
  { id: 2, memberId: 12, skillLevel: 5, rating: '9.00' },
  { id: 3, memberId: 13, skillLevel: null, rating: null },
  { id: 4, memberId: null, skillLevel: null, rating: '8.00' },
  { id: 5, memberId: 15, skillLevel: null, rating: '6.50' },
]

test('평점으로 채우기는 실력이 없는 회원 선수만 채운다', () => {
  // 2번은 이미 실력이 있고, 3번은 평점이 없고, 4번은 비회원이라 빠진다
  assert.deepEqual(ratingFills(rated, {}), { 1: 7, 5: 7 })
})

test('고쳐 둔 값(drafts)이 있는 선수는 덮어쓰지 않는다', () => {
  assert.deepEqual(ratingFills(rated, { 1: 3 }), { 5: 7 })
})

test('채울 선수가 없으면 빈 객체다', () => {
  assert.deepEqual(ratingFills([], {}), {})
  assert.deepEqual(ratingFills([{ id: 9, memberId: 1, skillLevel: 4, rating: '7.00' }], {}), {})
})

test('채우기는 입력을 바꾸지 않는다', () => {
  const drafts = { 1: 3 }
  ratingFills(rated, drafts)
  assert.deepEqual(drafts, { 1: 3 })
  assert.equal(rated[0].skillLevel, null)
})
