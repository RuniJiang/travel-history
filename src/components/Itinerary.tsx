import { displayPlace } from '../geo'
import { tr } from '../i18n'
import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  ArrowRight,
  CalendarDays,
  ChevronsUpDown,
  ClipboardList,
  Ellipsis,
  GripVertical,
  ListRestart,
  Plus,
  Eye,
  EyeOff,
  CircleHelp,
  Trash2,
  X,
  ArrowUp,
  ArrowDown,
  CornerDownLeft,
  Pencil,
  CopyPlus,
  Route,
  Camera,
  Timer,
} from 'lucide-react'
import { vehicle, artFor } from '../assets'
import {
  dateRange,
  isStationary,
  legMileage,
  mileage,
  legHeading,
  modeName,
  vehicleKey,
  yearLegs,
  type Clip,
  type Leg,
  type Project,
  type Timeline,
} from '../model'
import { Dialog, MiniSelect } from './Common'

export type LegAction =
  | 'edit'
  | 'remove'
  | 'up'
  | 'down'
  | 'return'
  | 'clone'
  | 'after'
  | 'focus'
  | 'reorder'
  | 'visibility'
export type ItineraryProps = {
  p: Project
  t: Timeline
  clip?: Clip
  playing: boolean
  pause: () => void
  action: (type: LegAction, l: Leg, target?: Leg) => void
  add: () => void
  bulk: () => void
  timing: () => void
  clear: () => void
  byYear: (s: string) => void
  sort: () => void
}

export function Itinerary({
  p,
  t,
  clip,
  playing,
  pause,
  action,
  add,
  bulk,
  timing,
  clear,
  byYear,
  sort,
}: ItineraryProps) {
  const years = [...new Set(p.legs.map((l) => l.start.slice(0, 4)))].sort().reverse()
  const [options, setOptions] = useState('')
  const [drag, setDrag] = useState<Leg>()
  const [over, setOver] = useState('')
  const [reviewing, review] = useState(false)
  const [menu, setMenu] = useState({ top: 0, right: 0 })
  const items = yearLegs(p)
  const total = mileage(t.stats.km)
  useEffect(() => {
    if (!options) return
    function close() {
      setOptions('')
    }
    function key(e: KeyboardEvent) {
      if (e.key === 'Escape') close()
    }
    window.addEventListener('resize', close)
    window.addEventListener('scroll', close)
    window.addEventListener('keydown', key)
    return () => {
      window.removeEventListener('resize', close)
      window.removeEventListener('scroll', close)
      window.removeEventListener('keydown', key)
    }
  }, [options])
  const flagged = items.filter((l) => l.review)
  const active = clip?.leg
  const outOfOrder = p.legs.some((l, i) => i > 0 && l.start < p.legs[i - 1].start)
  function act(a: LegAction, l: Leg) {
    setOptions('')
    action(a, l)
  }
  return (
    <div className="routes-panel">
      <div className="trip-meta">
        <div className="trip-title">
          <h2>{tr('我的行程', 'My trips')}</h2>
          {p.sample && <span className="sample">{tr('示例', 'Sample')}</span>}
          {!!flagged.length && (
            <button
              className="review-link"
              onClick={() => {
                pause()
                review(true)
              }}
              title={tr('查看待核对的行程', 'Show trips to review')}
            >
              <CircleHelp />
              {tr(flagged.length + ' 项待核对', flagged.length + ' to review')}
            </button>
          )}
          {years.length === 1 && (
            <span className="year-only">
              <CalendarDays size={15} />
              {years[0]}
              {tr(' 年', '')}
            </span>
          )}
          {years.length > 1 && (
            <MiniSelect
              value={p.year || 'all'}
              label={tr('查看年份', 'Filter by year')}
              order={['all', ...years]}
              options={Object.fromEntries([
                ['all', tr('全部年份', 'All years')],
                ...years.map((y) => [y, y + tr(' 年', '')]),
              ])}
              onChange={(s) => byYear(s === 'all' ? '' : s)}
            >
              <CalendarDays size={15} />
            </MiniSelect>
          )}
        </div>
        {total && (
          <div className="summary">
            <span
              title={tr(
                '只计算入片行程。地图里程按起终点或示意路线估算，有 GPX 时使用轨迹长度。',
                'Only trips in the video count. Distance is estimated from the endpoints or route unless a GPX track is available.'
              )}
            >
              <Route />
              {tr('约 ', '≈ ')}
              {total}
            </span>
          </div>
        )}
      </div>
      {reviewing && (
        <Dialog title={tr('待核对的行程', 'Trips to review')} size="review-dialog" close={() => review(false)}>
          <p className="muted fine">
            {tr(
              '这些备注只在编辑器中可见。点击行程修改，确认后可移除提醒。',
              'Only you can see these notes in the editor. Select a trip to edit it and clear the reminder.'
            )}
          </p>
          {flagged.map((l) => (
            <button
              className="review-item"
              key={l.id}
              onClick={() => {
                review(false)
                act('edit', l)
              }}
            >
              <span>
                <b>
                  {l.dateLabel || dateRange(l)}　{legHeading(l)}
                </b>
                <small>{l.review}</small>
              </span>
              <Pencil />
            </button>
          ))}
        </Dialog>
      )}
      <div
        className="stops"
        onWheel={() => {
          if (options) setOptions('')
        }}
      >
        {items.map((leg, i) => {
          const home = leg.mode === 'home'
          const stationary = isStationary(leg.mode)
          const reading = !leg.hidden && !stationary && legMileage(leg)
          const isActive = active?.id === leg.id
          const fromName = displayPlace(leg.from).name
          const toName = displayPlace(leg.to).name
          const single = stationary || fromName === toName
          const open = options === leg.id
          return (
            <div
              className={
                'leg-row' +
                (isActive ? ' selected' : '') +
                (open ? ' menu-open' : '') +
                (leg.hidden ? ' skipped' : '') +
                (over === leg.id ? ' drop' : '')
              }
              key={leg.id}
              data-leg={leg.id}
              aria-current={isActive ? 'step' : undefined}
              onDragOver={(e) => {
                if (drag && drag !== leg) {
                  e.preventDefault()
                  setOver(leg.id)
                }
              }}
              onDrop={(e) => {
                e.preventDefault()
                if (drag && drag !== leg) action('reorder', drag, leg)
                setOver('')
                setDrag(undefined)
              }}
            >
              <span
                draggable
                className="grip"
                title={tr('拖动调整顺序', 'Drag to reorder')}
                onDragStart={(e) => {
                  setDrag(leg)
                  e.dataTransfer.setData('text/plain', leg.id)
                  e.dataTransfer.effectAllowed = 'move'
                }}
                onDragEnd={() => {
                  setOver('')
                  setDrag(undefined)
                }}
              >
                <GripVertical />
              </span>
              <button
                className="leg-visual"
                title={tr('预览第 ' + (i + 1) + ' 段', 'Preview trip ' + (i + 1))}
                onClick={() => act('focus', leg)}
                aria-label={tr('定位到第 ' + (i + 1) + ' 段', 'Jump to trip ' + (i + 1))}
              >
                {leg.hidden ? (
                  <EyeOff />
                ) : (
                  <img src={vehicle(vehicleKey(leg))} draggable={false} alt={modeName(leg)} />
                )}
              </button>
              <button
                className="leg-body"
                onClick={() => act('edit', leg)}
                aria-label={tr(
                  '编辑行程 ' + (single ? legHeading(leg) : fromName + ' 到 ' + toName),
                  'Edit trip ' + (single ? legHeading(leg) : fromName + ' to ' + toName)
                )}
                title={leg.review || legHeading(leg)}
              >
                <b>
                  {single ? (
                    <span>{legHeading(leg)}</span>
                  ) : (
                    <>
                      <span>{fromName}</span>
                      <ArrowRight />
                      <span>{toName}</span>
                    </>
                  )}
                  {leg.review && (
                    <CircleHelp className="review-flag" aria-label={tr('待核对', 'Needs review')} />
                  )}
                </b>
                <small>
                  <span>{leg.dateLabel || dateRange(leg, years.length > 1 && !p.year)}</span>
                  <i />
                  <span>
                    {leg.hidden
                      ? home
                        ? tr('家 · 暂不入片', 'Home · Excluded')
                        : tr('暂不入片', 'Excluded')
                      : modeName(leg)}
                  </span>
                  {reading && (
                    <>
                      <i />
                      <strong>{reading}</strong>
                    </>
                  )}
                  {leg.photos.length > 0 && (
                    <em>
                      <Camera />
                      {leg.photos.length}
                    </em>
                  )}
                </small>
              </button>
              <button
                className="icon more"
                aria-label={tr('第 ' + (i + 1) + ' 段更多操作', 'More options for trip ' + (i + 1))}
                aria-expanded={open}
                onClick={(e) => {
                  pause()
                  const b = e.currentTarget.getBoundingClientRect()
                  setMenu({
                    right: Math.max(10, window.innerWidth - b.right),
                    top: Math.max(8, Math.min(window.innerHeight - 307, b.bottom + 5)),
                  })
                  setOptions(open ? '' : leg.id)
                  e.currentTarget.focus({ preventScroll: true })
                }}
              >
                <Ellipsis />
              </button>
              {open &&
                createPortal(
                  <>
                    <button
                      className="menu-backdrop"
                      aria-label={tr('收起操作', 'Close menu')}
                      onClick={() => setOptions('')}
                    />
                    <div className="leg-menu" style={menu}>
                      <button onClick={() => act('edit', leg)}>
                        <Pencil />
                        {tr('编辑行程', 'Edit trip')}
                      </button>
                      <button onClick={() => act('after', leg)}>
                        <Plus />
                        {home ? tr('从家出发', 'Start from home') : tr('在后面加一站', 'Add a stop after this')}
                      </button>
                      {!single && (
                        <button onClick={() => act('return', leg)}>
                          <CornerDownLeft />
                          {tr('添加返程', 'Add return trip')}
                        </button>
                      )}
                      <button onClick={() => act('visibility', leg)}>
                        {leg.hidden ? (
                          <>
                            <Eye />
                            {tr('加入视频', 'Include in video')}
                          </>
                        ) : (
                          <>
                            <EyeOff />
                            {tr('暂不入片', 'Exclude from video')}
                          </>
                        )}
                      </button>
                      <button onClick={() => act('clone', leg)}>
                        <CopyPlus />
                        {tr('复制这一段', 'Duplicate trip')}
                      </button>
                      <div className="split-actions">
                        <button onClick={() => act('up', leg)} disabled={!i}>
                          <ArrowUp />
                          {tr('上移', 'Move up')}
                        </button>
                        <button onClick={() => act('down', leg)} disabled={i === items.length - 1}>
                          <ArrowDown />
                          {tr('下移', 'Move down')}
                        </button>
                      </div>
                      <button className="danger" onClick={() => act('remove', leg)}>
                        <Trash2 />
                        {tr('删除行程', 'Delete trip')}
                      </button>
                    </div>
                  </>,
                  document.body
                )}
            </div>
          )
        })}
        {!items.length && (
          <div className="empty">
            <img src={artFor('suitcase.webp')} alt="" />
            <h3>{tr('第一站，去哪里？', 'Where to first?')}</h3>
            <p>
              {tr('记录一段路线、一次打卡，', 'Start with a route, a check-in,')}
              <br />
              {tr('或一个住过的地方。', 'or a place you’ve called home.')}
            </p>
          </div>
        )}
      </div>
      <div className="trip-bottom">
        {outOfOrder && (
          <button className="sort" onClick={sort}>
            <ChevronsUpDown />
            {tr('按日期排序', 'Sort by date')}
          </button>
        )}
        <button className="add" onClick={add}>
          <Plus />
          {tr('添加行程', 'Add a trip')}
        </button>
        <div className="small-tools">
          <button onClick={bulk}>
            <ClipboardList />
            {tr('批量录入', 'Paste trips')}
          </button>
          <i className="divider" />
          <button onClick={timing} title={tr('批量设置片段时长', 'Set clip durations')} aria-haspopup="dialog">
            <Timer />
            {tr('时长', 'Timing')}
          </button>
          {p.legs.length > 0 && (
            <>
              <i className="divider" />
              <button onClick={clear}>
                {p.sample ? (
                  <>
                    <X />
                    {tr('清空示例', 'Clear sample')}
                  </>
                ) : (
                  <>
                    <ListRestart />
                    {tr('清空行程', 'Clear trips')}
                  </>
                )}
              </button>
            </>
          )}
        </div>
        <span aria-live="polite" className="sr">
          {playing && active ? tr('正在播放 ', 'Now playing ') + displayPlace(active.to).name : ''}
        </span>
      </div>
    </div>
  )
}
