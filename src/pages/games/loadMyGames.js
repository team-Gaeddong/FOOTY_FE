import { listGamePages } from '../../api/games.js'
import { groupMyGames, withoutHostedGames } from './myGames.js'

// 목록을 끝까지 받는 데 쓰는 요청 수의 안전 상한. 100개씩 20번이면 경기 2000개까지 본다.
export const MAX_PAGES = 20

// BE `GET /games?role=...`(BE D-37)가 거른 결과만 쪽마다 받아 모은다. 경기별 상세는 부르지 않는다.
// truncated가 true면 상한 때문에 마지막 쪽 경기(일시가 먼 경기)를 못 봤다는 뜻이다.
// 화면이 이미 떠났으면(isActive가 false) 남은 페이지는 더 받지 않는다.
async function collectGames(role, isActive) {
  const games = []
  let pagesRead = 0
  let totalPages = 0
  for await (const data of listGamePages({ maxPages: MAX_PAGES, role })) {
    games.push(...data.games)
    pagesRead += 1
    totalPages = data.totalPages
    if (!isActive()) break
  }

  return { games, truncated: totalPages > pagesRead }
}

// 내가 만든 경기(`role=host`)와 참가한 경기(`role=joined`)를 함께 불러온다. 둘 중 하나라도 실패하면 실패다.
// `role=joined`는 내가 만든 경기도 포함하므로 참가한 경기에서는 내가 만든 경기를 뺀다.
// 반환: { hosted, joined, truncated }. hosted·joined는 { upcoming, finished }다.
export async function loadMyGames({ isActive = () => true } = {}) {
  const [hosted, joined] = await Promise.all([
    collectGames('host', isActive),
    collectGames('joined', isActive),
  ])

  return {
    hosted: groupMyGames(hosted.games),
    joined: groupMyGames(withoutHostedGames(joined.games, hosted.games)),
    truncated: hosted.truncated || joined.truncated,
  }
}
