import { startTransition, useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { useAuth } from '../../auth/useAuth.js'
import { Button } from '../../components/Button.jsx'
import { ErrorMessage } from '../../components/ErrorMessage.jsx'
import {
  ArrowRightIcon,
  CalendarIcon,
  PinIcon,
  PlusIcon,
  RepeatIcon,
  UsersIcon,
} from '../../components/Icons.jsx'
import { StateCard } from '../../components/StateCard.jsx'
import { GameStatusBadge } from '../gameDetail/GameStatusBadge.jsx'
import { capacityText, dateTimeLabel } from '../home/homeCalendar.js'
import { loadMyGames } from './loadMyGames.js'
import { joinedStatusGuide, loadErrorMessage, statusGuide } from './myGames.js'
import styles from './MyGamesPage.module.css'

// 내가 만든 경기와 참가한 경기를 각각 예정된 경기와 종료된 경기로 나눠 보여준다(제안서 ⑭·③).
// BE `GET /games?role=host`·`role=joined`(BE D-37)로 받는다. "참가한 경기"는 시안에 없어서
// 김태균 요청(2026-11-30, FD-21)으로 "내가 만든 경기"와 나란히 두 탭으로 나눴다.
export function MyGamesPage() {
  const navigate = useNavigate()
  const { clearSession } = useAuth()
  const [retryCount, setRetryCount] = useState(0)
  const [result, setResult] = useState(null) // { key, data } | { key, error }
  const current = result?.key === retryCount ? result : null

  useEffect(() => {
    let active = true

    loadMyGames({ isActive: () => active })
      .then((data) => {
        if (active) setResult({ key: retryCount, data })
      })
      .catch((error) => {
        if (!active) return
        if (error?.code === 'MEMBER_404_1') {
          navigate('/login', { replace: true, state: { error: 'member_not_found' } })
          startTransition(() => clearSession())
          return
        }
        setResult({ key: retryCount, error })
      })

    return () => {
      active = false
    }
  }, [retryCount, navigate, clearSession])

  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <div className={styles.headerText}>
          <h1 className={styles.title}>내 경기</h1>
          <p className={styles.lead}>내가 만들었거나 참가한 경기예요.</p>
        </div>
        <Button as={Link} to="/games/new" fit="auto" className={styles.create}>
          <PlusIcon size={18} />
          경기 만들기
        </Button>
      </header>

      {!current ? (
        <p className={styles.message} role="status">
          내 경기를 불러오는 중…
        </p>
      ) : current.error ? (
        <div className={styles.message}>
          <ErrorMessage>{loadErrorMessage(current.error)}</ErrorMessage>
          <Button
            variant="secondary"
            fit="auto"
            onClick={() => setRetryCount((count) => count + 1)}
          >
            다시 시도
          </Button>
        </div>
      ) : (
        <MyGamesContent data={current.data} />
      )}
    </main>
  )
}

function hasGames({ upcoming, finished }) {
  return upcoming.length > 0 || finished.length > 0
}

function MyGamesContent({ data }) {
  const { hosted, joined, truncated } = data
  const isEmpty = !hasGames(hosted) && !hasGames(joined)

  return (
    <>
      {truncated && (
        <p className={styles.notice} role="status">
          경기가 많아 일부만 불러왔어요. 일정이 먼 경기가 보이지 않을 수 있어요.
        </p>
      )}
      {isEmpty ? (
        <StateCard
          icon={<CalendarIcon size={22} />}
          title={truncated ? '불러온 경기 중에는 내 경기가 없어요' : '아직 만들거나 참가한 경기가 없어요'}
          actions={
            <>
              <Button as={Link} to="/games/new" fit="auto">
                경기 만들기
              </Button>
              <Button as={Link} to="/" variant="secondary" fit="auto">
                경기 둘러보기
              </Button>
            </>
          }
        >
          {truncated
            ? '경기를 만들거나 참가하면 여기에 모여요.'
            : '첫 경기를 직접 만들거나, 열려 있는 경기에 참가해 보세요.'}
        </StateCard>
      ) : (
        <MyGameTabs hosted={hosted} joined={joined} />
      )}
    </>
  )
}

const TABS = [
  { key: 'hosted', label: '내가 만든 경기', role: 'host', emptyText: '아직 만든 경기가 없어요.' },
  { key: 'joined', label: '참가한 경기', role: 'joined', emptyText: '아직 참가한 경기가 없어요.' },
]

function gameCount({ upcoming, finished }) {
  return upcoming.length + finished.length
}

// "내가 만든 경기"와 "참가한 경기"를 탭으로 나눠 한 번에 하나만 보여준다. 선택한 탭은 주소(?tab=)에 담아
// 경기 상세에 갔다가 돌아와도 같은 탭이 열리게 한다. 주소에 없으면 만든 경기가 있으면 그쪽, 없고 참가한
// 경기만 있으면 참가한 경기를 연다.
function MyGameTabs({ hosted, joined }) {
  const [searchParams, setSearchParams] = useSearchParams()
  const groups = { hosted, joined }
  const requested = searchParams.get('tab')
  const fallback = !hasGames(hosted) && hasGames(joined) ? 'joined' : 'hosted'
  const selectedKey = TABS.some((tab) => tab.key === requested) ? requested : fallback
  const selected = TABS.find((tab) => tab.key === selectedKey)
  const selectedGroups = groups[selectedKey]

  function select(key) {
    setSearchParams({ tab: key }, { replace: true })
  }

  // 화살표·Home·End로 탭을 옮긴다(탭은 선택된 것만 Tab 키로 들어온다)
  function handleKeyDown(event) {
    const index = TABS.findIndex((tab) => tab.key === selectedKey)
    let next = null
    if (event.key === 'ArrowRight') next = TABS[(index + 1) % TABS.length]
    else if (event.key === 'ArrowLeft') next = TABS[(index - 1 + TABS.length) % TABS.length]
    else if (event.key === 'Home') next = TABS[0]
    else if (event.key === 'End') next = TABS[TABS.length - 1]
    if (!next) return
    event.preventDefault()
    select(next.key)
    document.getElementById(`my-games-tab-${next.key}`)?.focus()
  }

  return (
    <>
      <div className={styles.tabs} role="tablist" aria-label="내 경기 구분" onKeyDown={handleKeyDown}>
        {TABS.map((tab) => {
          const isSelected = tab.key === selectedKey
          return (
            <button
              key={tab.key}
              id={`my-games-tab-${tab.key}`}
              type="button"
              role="tab"
              className={styles.tab}
              aria-selected={isSelected}
              aria-controls="my-games-panel"
              tabIndex={isSelected ? 0 : -1}
              onClick={() => select(tab.key)}
            >
              {tab.label}
              <span className={styles.tabCount}>{gameCount(groups[tab.key])}</span>
            </button>
          )
        })}
      </div>
      <div
        id="my-games-panel"
        className={styles.panel}
        role="tabpanel"
        aria-labelledby={`my-games-tab-${selectedKey}`}
      >
        {hasGames(selectedGroups) ? (
          <>
            <MyGameSection id={`${selectedKey}-upcoming`} title="예정된 경기" role={selected.role} games={selectedGroups.upcoming} emptyText="예정된 경기가 없어요." />
            <MyGameSection id={`${selectedKey}-finished`} title="종료된 경기" role={selected.role} games={selectedGroups.finished} emptyText="종료된 경기가 없어요." />
          </>
        ) : (
          <p className={styles.emptyText}>{selected.emptyText}</p>
        )}
      </div>
    </>
  )
}

function MyGameSection({ id, title, role, games, emptyText }) {
  const headingId = `my-games-${id}`

  return (
    <section className={styles.section} aria-labelledby={headingId}>
      <div className={styles.sectionHeader}>
        <h2 id={headingId} className={styles.sectionTitle}>
          {title}
        </h2>
        <span className={styles.count}>{games.length}개</span>
      </div>
      {games.length === 0 ? (
        <p className={styles.emptyText}>{emptyText}</p>
      ) : (
        <ul className={styles.list}>
          {games.map((game) => (
            <li key={game.id}>
              <GameCard game={game} role={role} />
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

function GameCard({ game, role }) {
  const titleId = `my-game-title-${game.id}`
  const isHost = role === 'host'

  return (
    <article className={styles.card} aria-labelledby={titleId}>
      <div className={styles.badgeRow}>
        <GameStatusBadge game={game} />
      </div>
      <h3 id={titleId} className={styles.cardTitle}>
        {game.title}
      </h3>
      <ul className={styles.meta}>
        <li>
          <CalendarIcon size={16} />
          <span>{dateTimeLabel(game.playDate)}</span>
        </li>
        <li>
          <PinIcon size={16} />
          <span>{game.location}</span>
        </li>
        <li>
          <UsersIcon size={16} />
          <span>{capacityText(game)}</span>
        </li>
      </ul>
      <hr className={styles.divider} />
      <div className={styles.footer}>
        <p className={styles.guide}>{isHost ? statusGuide(game.status) : joinedStatusGuide(game.status)}</p>
        {!isHost ? (
          <Button
            as={Link}
            to={`/games/${game.id}`}
            variant="secondary"
            fit="auto"
            aria-label={`${game.title}, 경기 보기`}
          >
            경기 보기
            <ArrowRightIcon size={18} />
          </Button>
        ) : game.status === 'FINISHED' ? (
          <Button
            as={Link}
            to={`/games/${game.id}/rematch`}
            state={{ sourceGame: game }}
            variant="secondary"
            fit="auto"
            aria-label={`${game.title}, 재경기 만들기`}
          >
            <RepeatIcon size={18} />
            재경기 만들기
          </Button>
        ) : (
          <Button
            as={Link}
            to={`/games/${game.id}`}
            variant={game.status === 'RECRUITING' ? 'primary' : 'secondary'}
            fit="auto"
            aria-label={`${game.title}, 경기 관리`}
          >
            경기 관리
            <ArrowRightIcon size={18} />
          </Button>
        )}
      </div>
    </article>
  )
}
