import { Check, ChevronRight, Globe2, LoaderCircle, LocateFixed, MapPin, X } from 'lucide-react'
import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { displayPlace, exactPlace, localPlaces, searchAddress, type Place } from '../geo'
import { getLanguage, tr } from '../i18n'

export type LocationInput = { text: string; place?: Place }
export const valueOf = (place?: Place): LocationInput => ({
  text: place ? displayPlace(place).name : '',
  place,
})
export const lookup = (text: string): LocationInput => ({ text, place: exactPlace(text) })

function subtitle(place: Place) {
  const { name, country, detail } = place
  return [country, detail !== name && detail !== country && detail].filter(Boolean).join(' · ') || name
}

export function PlaceField({
  value,
  label,
  change,
  start = false,
  compact = false,
  placeholder,
}: {
  value: LocationInput
  label: string
  change: (input: LocationInput) => void
  start?: boolean
  compact?: boolean
  placeholder?: string
}) {
  const [open, toggle] = useState(false)
  const [active, setActive] = useState(-1)
  const [remote, setRemote] = useState<Place[]>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const cancel = useRef<AbortController>(null)
  const field = useRef<HTMLInputElement>(null)
  const wrapper = useRef<HTMLDivElement>(null)
  const id = useId()
  const language = getLanguage()
  const matches = useMemo(() => (value.text ? localPlaces(value.text) : []), [value.text, language])
  const result = remote?.map(displayPlace) ?? matches
  const selected = value.place && displayPlace(value.place)
  useEffect(() => () => cancel.current?.abort(), [])
  useEffect(() => {
    if (!open) return
    const outside = (e: PointerEvent) => {
      if (!wrapper.current?.contains(e.target as Node)) toggle(false)
    }
    document.addEventListener('pointerdown', outside)
    return () => document.removeEventListener('pointerdown', outside)
  }, [open])
  useLayoutEffect(() => {
    const el = wrapper.current,
      box = el?.closest<HTMLElement>('.dialog-content')
    const popup = el?.querySelector<HTMLElement>('.suggestions')
    if (!open || !box || !el || !popup) return
    const position = () => {
      const field = el.getBoundingClientRect(),
        parent = box.getBoundingClientRect()
      const below = Math.min(parent.bottom, window.innerHeight) - field.bottom - 10
      const above = field.top - Math.max(parent.top, 0) - 10
      const up = below < Math.min(popup.scrollHeight, 287) && above > below
      popup.classList.toggle('above', up)
      popup.style.maxHeight = Math.max(118, up ? above : below) + 'px'
      popup.style.overflowY = 'auto'
    }
    position()
    window.addEventListener('resize', position)
    return () => window.removeEventListener('resize', position)
  }, [open, busy, remote, value, result.length, language])
  function type(text: string) {
    cancel.current?.abort()
    setBusy(false)
    change(lookup(text))
    setActive(-1)
    setRemote(undefined)
    setError('')
    toggle(true)
  }
  function pick(place: Place) {
    cancel.current?.abort()
    change(valueOf(place))
    setRemote(undefined)
    setActive(-1)
    toggle(false)
    setError('')
    setBusy(false)
    field.current?.blur()
  }
  async function online() {
    cancel.current?.abort()
    const ctl = new AbortController()
    cancel.current = ctl
    setBusy(true)
    setError('')
    setRemote([])
    setActive(-1)
    try {
      const data = await searchAddress(value.text, ctl.signal)
      if (!ctl.signal.aborted) setRemote(data)
    } catch (err) {
      if (!ctl.signal.aborted) setError((err as Error).message)
    } finally {
      if (!ctl.signal.aborted) setBusy(false)
    }
  }
  const query = value.text.trim()
  return (
    <div
      className={'place-field' + (start ? ' start' : '') + (compact ? ' compact-field' : '')}
      ref={wrapper}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node)) toggle(false)
      }}
    >
      <div className="address-input">
        <MapPin />
        <input
          type="text"
          aria-label={label}
          role="combobox"
          autoComplete="off"
          maxLength={300}
          aria-expanded={open}
          aria-controls={id}
          aria-autocomplete="list"
          aria-activedescendant={active >= 0 ? id + '-' + active : undefined}
          ref={field}
          value={value.text}
          placeholder={placeholder ?? tr('城市、机场或详细地址', 'City, airport or address')}
          onFocus={(e) => {
            toggle(true)
            e.currentTarget.select()
          }}
          onClick={() => toggle(true)}
          onKeyDown={(e) => {
            if (e.nativeEvent.isComposing) return
            if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
              e.preventDefault()
              toggle(true)
              const next = Math.max(-1, Math.min(active + (e.key === 'ArrowDown' ? 1 : -1), result.length - 1))
              setActive(next)
              document.getElementById(id + '-' + next)?.scrollIntoView({ block: 'nearest' })
            }
            if (e.key === 'Escape' && open) {
              e.preventDefault()
              e.stopPropagation()
              toggle(false)
            }
            if (e.key === 'Enter') {
              e.preventDefault()
              // A results list can open underneath a stationary mouse. Only
              // arrow keys, never hover, move the keyboard selection.
              const option = result[active] ?? (!remote && value.place ? value.place : result[0])
              if (option && open) pick(option)
              else if (value.place) pick(value.place)
              else {
                setError(
                  tr('请点击「联网查地址」，或粘贴经纬度。', 'Select “Search online” or paste coordinates.')
                )
                toggle(true)
              }
            }
          }}
          onChange={(e) => type(e.target.value)}
        />
        {value.text && (
          <button
            type="button"
            className="clear-place"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              type('')
              field.current?.focus()
            }}
            aria-label={tr('清空' + label, 'Clear ' + label.toLowerCase())}
          >
            <X />
          </button>
        )}
      </div>
      {selected && !compact && (
        <span className="address-info" title={subtitle(selected)}>
          <Check />
          {subtitle(selected)}
        </span>
      )}
      {open && (
        <div className="suggestions" onMouseDown={(e) => e.preventDefault()}>
          {query && (
            <div className="online-row">
              <button type="button" disabled={busy} onClick={online}>
                {busy ? <LoaderCircle className="spin" /> : <Globe2 />}
                {busy ? tr('正在查询…', 'Searching…') : tr('联网查地址', 'Search online')}
                <ChevronRight />
              </button>
              <span>{tr('仅点击时向 Photon 发送', 'Sent to Photon on click')}</span>
            </div>
          )}
          <div id={id} role="listbox" aria-label={tr(label + '候选', label + ' suggestions')}>
            {result.map((place, i) => (
              <button
                type="button"
                key={i}
                id={id + '-' + i}
                role="option"
                aria-selected={active === i}
                onClick={() => pick(place)}
              >
                <MapPin />
                <span>
                  <b>{place.name}</b>
                  <small>{subtitle(place)}</small>
                </span>
              </button>
            ))}
          </div>
          {!result.length && !busy && (
            <div className="place-tip">
              {error ||
                (query &&
                  (remote
                    ? tr(
                        '未找到地址。试试加上城市名，海外地址可用当地语言或英文。',
                        'No results. Add a city or try the local spelling.'
                      )
                    : tr(
                        '本机没有匹配。可联网查街道或门牌号。',
                        'No offline match. Search online for a street address.'
                      )))}
              <span>
                <LocateFixed />
                {tr('也可以输入纬度和经度', 'You can also enter latitude and longitude')}
              </span>
              <small>
                {tr(
                  '例如 31.2304, 121.4737 或 家 @ 31.23, 121.47',
                  'Try 31.2304, 121.4737 or Home @ 31.23, 121.47'
                )}
              </small>
            </div>
          )}
          {remote && (
            <div className="attribution">
              <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">
                © OpenStreetMap contributors
              </a>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
