import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  groupMyGames,
  joinedStatusGuide,
  loadErrorMessage,
  statusGuide,
  withoutHostedGames,
} from './myGames.js'

function game(id, status, playDate) {
  return { id, title: `경기 ${id}`, playDate, location: '구장', maxPlayers: 12, teamCount: 2, status }
}

const ids = (games) => games.map((candidate) => candidate.id)

test('모집 중·팀 확정은 예정, 경기 종료는 종료로 나눈다', () => {
  const games = [
    game(1, 'RECRUITING', '2026-12-01T10:00:00'),
    game(2, 'CONFIRMED', '2026-12-02T10:00:00'),
    game(3, 'FINISHED', '2026-11-01T10:00:00'),
  ]
  const { upcoming, finished } = groupMyGames(games)
  assert.deepEqual(ids(upcoming), [1, 2])
  assert.deepEqual(ids(finished), [3])
})

test('예정된 경기는 가까운 일시부터, 종료된 경기는 최근 일시부터 정렬한다', () => {
  const games = [
    game(1, 'RECRUITING', '2026-12-20T10:00:00'),
    game(2, 'CONFIRMED', '2026-12-05T18:30:00'),
    game(3, 'RECRUITING', '2026-12-05T09:00:00'),
    game(4, 'FINISHED', '2026-10-01T10:00:00'),
    game(5, 'FINISHED', '2026-11-15T20:00:00'),
    game(6, 'FINISHED', '2026-11-15T09:00:00'),
  ]
  const { upcoming, finished } = groupMyGames(games)
  assert.deepEqual(ids(upcoming), [3, 2, 1])
  assert.deepEqual(ids(finished), [5, 6, 4])
})

test('일시가 같으면 예정은 id 오름차순, 종료는 id 내림차순이다', () => {
  const games = [
    game(11, 'RECRUITING', '2026-12-05T10:00:00'),
    game(10, 'RECRUITING', '2026-12-05T10:00:00'),
    game(21, 'FINISHED', '2026-11-05T10:00:00'),
    game(22, 'FINISHED', '2026-11-05T10:00:00'),
  ]
  const { upcoming, finished } = groupMyGames(games)
  assert.deepEqual(ids(upcoming), [10, 11])
  assert.deepEqual(ids(finished), [22, 21])
})

test('일시가 없는 경기는 어느 그룹에서든 맨 뒤에 둔다', () => {
  const games = [
    game(1, 'RECRUITING', undefined),
    game(2, 'RECRUITING', '2026-12-05T10:00:00'),
    game(3, 'FINISHED', null),
    game(4, 'FINISHED', '2026-11-05T10:00:00'),
  ]
  const { upcoming, finished } = groupMyGames(games)
  assert.deepEqual(ids(upcoming), [2, 1])
  assert.deepEqual(ids(finished), [4, 3])
})

test('목록이 비어 있으면 두 그룹 모두 비어 있다', () => {
  assert.deepEqual(groupMyGames([]), { upcoming: [], finished: [] })
})

test('페이지 사이에 같은 경기가 두 번 와도 한 번만 센다', () => {
  const games = [
    game(1, 'RECRUITING', '2026-12-01T10:00:00'),
    game(1, 'RECRUITING', '2026-12-01T10:00:00'),
    game(2, 'FINISHED', '2026-11-01T10:00:00'),
    game(2, 'FINISHED', '2026-11-01T10:00:00'),
  ]
  const { upcoming, finished } = groupMyGames(games)
  assert.deepEqual(ids(upcoming), [1])
  assert.deepEqual(ids(finished), [2])
})

test('알 수 없는 상태의 경기는 예정·종료 어느 쪽에도 넣지 않는다', () => {
  const games = [game(1, 'CANCELED', '2026-12-01T10:00:00')]
  assert.deepEqual(groupMyGames(games), { upcoming: [], finished: [] })
})

test('입력 배열을 바꾸지 않는다', () => {
  const games = [
    game(2, 'RECRUITING', '2026-12-05T10:00:00'),
    game(1, 'RECRUITING', '2026-12-01T10:00:00'),
  ]
  groupMyGames(games)
  assert.deepEqual(ids(games), [2, 1])
})

test('불러오기 실패 안내는 status와 code로 고른다', () => {
  assert.match(loadErrorMessage({ status: 0, code: null }), /서버에 연결할 수 없습니다/)
  assert.match(loadErrorMessage({ status: 403, code: 'MEMBER_403_1' }), /온보딩을 마친 뒤/)
  assert.match(loadErrorMessage({ status: 401, code: 'AUTH_401_1' }), /로그인이 필요합니다/)
  assert.match(loadErrorMessage({ status: 500, code: null }), /불러오지 못했습니다/)
  assert.match(loadErrorMessage(new Error('boom')), /불러오지 못했습니다/)
})

test('불러오기 실패 안내는 BE message 문구를 쓰지 않는다', () => {
  const message = loadErrorMessage({ status: 500, code: 'GLOBAL_500_1', message: '내부 서버 문구' })
  assert.doesNotMatch(message, /내부 서버 문구/)
})

test('상태별 안내 문구는 시안대로다', () => {
  assert.equal(statusGuide('RECRUITING'), '선수를 모으고 실력을 매기는 단계예요.')
  assert.equal(statusGuide('CONFIRMED'), '팀이 확정됐어요. 경기 후 종료해 주세요.')
  assert.equal(statusGuide('FINISHED'), '평가·MVP 결과를 보고 다음 경기를 열 수 있어요.')
  assert.equal(statusGuide('CANCELED'), '')
})

test('참가한 경기에서는 내가 만든 경기를 뺀다(role=joined는 내가 만든 경기도 준다)', () => {
  const hosted = [game(1, 'RECRUITING', '2026-12-01T10:00:00'), game(2, 'FINISHED', '2026-11-01T10:00:00')]
  const joined = [
    game(1, 'RECRUITING', '2026-12-01T10:00:00'),
    game(3, 'CONFIRMED', '2026-12-03T10:00:00'),
    game(2, 'FINISHED', '2026-11-01T10:00:00'),
    game(4, 'FINISHED', '2026-10-01T10:00:00'),
  ]
  assert.deepEqual(ids(withoutHostedGames(joined, hosted)), [3, 4])
})

test('내가 만든 경기가 없으면 참가한 경기를 그대로 둔다', () => {
  const joined = [game(3, 'CONFIRMED', '2026-12-03T10:00:00')]
  assert.deepEqual(ids(withoutHostedGames(joined, [])), [3])
  assert.deepEqual(withoutHostedGames([], [game(1, 'RECRUITING', '2026-12-01T10:00:00')]), [])
})

test('참가한 경기도 같은 규칙으로 예정·종료로 나눈다', () => {
  const hosted = [game(1, 'RECRUITING', '2026-12-01T10:00:00')]
  const joined = [
    game(1, 'RECRUITING', '2026-12-01T10:00:00'),
    game(3, 'CONFIRMED', '2026-12-03T10:00:00'),
    game(4, 'FINISHED', '2026-10-01T10:00:00'),
    game(5, 'RECRUITING', '2026-12-02T10:00:00'),
  ]
  const { upcoming, finished } = groupMyGames(withoutHostedGames(joined, hosted))
  assert.deepEqual(ids(upcoming), [5, 3])
  assert.deepEqual(ids(finished), [4])
})

test('참가한 경기 안내 문구는 참가자 입장이다', () => {
  assert.equal(joinedStatusGuide('RECRUITING'), '파티장이 선수를 모으는 중이에요.')
  assert.equal(joinedStatusGuide('CONFIRMED'), '팀이 확정됐어요. 팀 탭에서 내 팀을 확인해요.')
  assert.equal(joinedStatusGuide('FINISHED'), '평가·MVP 결과를 볼 수 있어요.')
  assert.equal(joinedStatusGuide('CANCELED'), '')
})
