import { Globe2, Map as MapIcon } from 'lucide-react'
import { tr } from '../i18n'
import { repeatStyles, type RepeatStyle } from '../model'
import { Toggle } from './Common'

type Choice<T> = { value: T; onChange: (next: T) => void }

export function ProjectionPicker({ value, onChange }: Choice<boolean>) {
  return (
    <div className="choices projection-picker" role="group" aria-label={tr('全景地图', 'Overview map')}>
      <button aria-pressed={!value} onClick={() => onChange(false)}>
        <Globe2 />
        {tr('地球', 'Globe')}
      </button>
      <button aria-pressed={value} onClick={() => onChange(true)}>
        <MapIcon />
        {tr('平面地图', 'Flat map')}
      </button>
    </div>
  )
}

function RouteSketch({ style }: { style: RepeatStyle }) {
  return (
    <svg viewBox="0 0 74 31" fill="none" aria-hidden="true">
      <g stroke="currentColor" strokeWidth="1.9" strokeLinecap="round">
        <path
          d={style === 'lanes' ? 'M6 25 Q37 -17 68 25' : 'M6 25 Q37 -5 68 25'}
          strokeDasharray={style === 'lanes' ? undefined : '4 4'}
        />
        {style === 'lanes' && <path d="M6 25 Q37 -2 68 25 M6 25 Q37 14 68 25" />}
        <circle cx="6" cy="25" r="3.4" fill="var(--sheet)" />
        <circle cx="68" cy="25" r="3.4" fill="var(--sheet)" />
      </g>
      {style === 'count' && (
        <>
          <rect
            x="24"
            y="1"
            width="26"
            height="18"
            rx="6"
            fill="var(--sheet)"
            stroke="currentColor"
            strokeWidth="1.5"
          />
          <text x="37" y="14.3" fontSize="13" fontWeight="800" textAnchor="middle" fill="currentColor">
            ×3
          </text>
        </>
      )}
    </svg>
  )
}

export function RepeatPicker({ value, onChange }: Choice<RepeatStyle>) {
  const labels = { count: tr('标次数', 'Count'), lanes: tr('多条弧线', 'Arcs'), single: tr('单线', 'Single') }
  return (
    <div className="choices repeat-picker" role="group" aria-label={tr('往返路线', 'Repeat routes')}>
      {repeatStyles.map((style) => (
        <button key={style} aria-pressed={style === value} onClick={() => onChange(style)}>
          <RouteSketch style={style} />
          {labels[style]}
        </button>
      ))}
    </div>
  )
}

export function RepeatHint({ value }: { value: RepeatStyle }) {
  const hints = {
    count: tr(
      '同一路线每个单程算 1 次，往返一次显示 ×2。',
      'Each one-way trip counts once. A round trip shows ×2.'
    ),
    lanes: tr(
      '每次经过多画一条，超过 4 条后标出总次数。',
      'Each trip adds an arc. After four, a tag shows the total.'
    ),
    single: tr('重复经过同一路线，只保留一条线。', 'All trips on the same route share one line.'),
  }
  return <p className="map-tip">{hints[value]}</p>
}

export function QRPicker({ value, onChange, image = false }: Choice<boolean> & { image?: boolean }) {
  return (
    <div className="qr-choice">
      <Toggle
        label={image ? tr('添加二维码', 'Include QR code') : tr('片尾二维码', 'Closing QR code')}
        checked={value}
        onChange={onChange}
      />
      {value && (
        <p className="map-tip">
          {tr('扫码打开中文版编辑器，链接不含行程。', 'Scans open the English editor. No trip data is shared.')}
        </p>
      )}
    </div>
  )
}
