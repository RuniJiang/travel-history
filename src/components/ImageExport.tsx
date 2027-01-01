import { geoDistance } from 'd3-geo'
import { Download, LoaderCircle, RotateCw } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { tr } from '../i18n'
import { safeName } from '../library'
import { coords, displayTitle, type Project } from '../model'
import type { Film } from '../map/film'
import { mapPoster } from '../map/poster'
import { Dialog, RatioPicker } from './Common'
import { ProjectionPicker, QRPicker, RepeatHint, RepeatPicker } from './MapOptions'

export function ImageDialog({ p, film, close }: { p: Project; film: Film; close: () => void }) {
  const { home, timeline } = film
  const wraps = timeline.visits.some((v) => geoDistance([home.lon, home.lat], coords(v.place)) > 1.36)
  const [flatMap, setFlatMap] = useState(p.flatMap || wraps)
  const [ratio, setRatio] = useState(p.ratio)
  const [repeatStyle, setRepeatStyle] = useState(p.repeatStyle)
  const [showQR, setShowQR] = useState(p.outro && p.showQR)
  const [scale, setScale] = useState(3)
  const [retry, setRetry] = useState(0)
  const preview = useRef<HTMLCanvasElement>(null)
  const image = useMemo(
    () => mapPoster({ ...p, ratio, flatMap, repeatStyle, showQR }),
    [p, ratio, flatMap, repeatStyle, showQR, retry, scale]
  )
  const width = image.w * scale,
    height = image.h * scale
  const [result, setResult] = useState<{ image: typeof image; url: string }>()
  const ready = result?.image === image
  const name = safeName(displayTitle(p.title, p.customTitle)) + '-map.png'
  useEffect(() => {
    let canceled = false,
      url = ''
    const canvas = preview.current!
    function finish(blob: Blob | null) {
      if (canceled) return
      if (!blob && scale > 1) {
        setScale(scale - 1)
        return
      }
      if (blob) url = URL.createObjectURL(blob)
      setResult({ image, url })
    }
    const handle = requestAnimationFrame(() => {
      try {
        const ctx = canvas.getContext('2d', { alpha: false })
        if (!ctx) return finish(null)
        image.draw(ctx)
        canvas.toBlob(finish, 'image/png')
      } catch {
        finish(null)
      }
    })
    return () => {
      canceled = true
      cancelAnimationFrame(handle)
      if (url) URL.revokeObjectURL(url)
    }
  }, [image, scale])
  return (
    <Dialog
      title={tr('导出图片', 'Export image')}
      close={close}
      size="image-dialog"
      footer={
        <>
          <span className="map-dimensions" aria-live="polite">
            PNG · {width} × {height}
          </span>
          {ready && result.url ? (
            <a className="primary" href={result.url} download={name}>
              <Download />
              {tr('下载 PNG', 'Download PNG')}
            </a>
          ) : ready ? (
            <button className="secondary" onClick={() => setRetry((v) => v + 1)}>
              <RotateCw />
              {tr('重试', 'Retry')}
            </button>
          ) : (
            <button className="primary" disabled>
              <LoaderCircle className="spin" />
              {tr('正在生成…', 'Preparing…')}
            </button>
          )}
        </>
      }
    >
      <div className="map-sheet">
        <div className="map-sheet-main">
          <div className="map-paper">
            <canvas
              ref={preview}
              width={width}
              height={height}
              hidden={!!(ready && result.url)}
              aria-label={tr('全程地图预览', 'Route map preview')}
            />
            {ready && result.url && <img src={result.url} alt={tr('全程地图预览', 'Route map preview')} />}
          </div>
          <p className="map-tip" role="status">
            {ready && !result.url
              ? tr('图片生成失败，请重试。', 'Image export failed. Please retry.')
              : wraps && !flatMap
                ? tr(
                    '部分地点在地球背面。选择平面地图可显示全部地点。',
                    'Some stops face away from you. Choose Flat map to see them all.'
                  )
                : tr(
                    '包含当前筛选的行程。这里的设置只影响图片。',
                    'Includes the trips in view. Changes here apply only to this image.'
                  )}
          </p>
        </div>
        <div className="map-sheet-settings">
          <h3>{tr('全景地图', 'Overview map')}</h3>
          <ProjectionPicker value={flatMap} onChange={setFlatMap} />
          <h3>{tr('画面比例', 'Aspect ratio')}</h3>
          <RatioPicker value={ratio} onChange={setRatio} />
          <h3>{tr('往返路线', 'Repeat routes')}</h3>
          <RepeatPicker value={repeatStyle} onChange={setRepeatStyle} />
          <RepeatHint value={repeatStyle} />
          <QRPicker value={showQR} onChange={setShowQR} image />
        </div>
      </div>
    </Dialog>
  )
}
