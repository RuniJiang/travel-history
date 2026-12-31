import { tr } from '../i18n'
import { Check, ChevronDown, X } from 'lucide-react'
import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { formats, type Ratio } from '../model'

export function Dialog({
  title,
  children,
  close,
  size = '',
  footer,
  label,
  sticky = false,
}: {
  title: string
  children: ReactNode
  close: () => void
  size?: string
  footer?: ReactNode
  label?: ReactNode
  sticky?: boolean
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const id = useId()
  useEffect(() => {
    const d = ref.current!
    d.showModal()
    return () => d.close()
  }, [])
  return (
    <dialog
      ref={ref}
      className={'popup ' + size}
      aria-labelledby={id}
      onCancel={(e) => {
        e.preventDefault()
        if (!sticky) close()
      }}
      onClick={(e) => {
        if (e.target !== e.currentTarget || sticky) return
        const b = e.currentTarget.getBoundingClientRect()
        if (e.clientX < b.left || e.clientY < b.top || e.clientX > b.right || e.clientY > b.bottom) close()
      }}
    >
      <div className="dialog-body">
        <div className="dialog-head">
          <h2 id={id}>{title}</h2>
          {label}
          {!sticky && (
            <button type="button" className="icon ml-auto" aria-label={tr('关闭', 'Close')} onClick={close}>
              <X />
            </button>
          )}
        </div>
        <div className="dialog-content">{children}</div>
        {footer && <div className="dialog-foot">{footer}</div>}
      </div>
    </dialog>
  )
}

export function Toggle({
  label,
  checked,
  onChange,
}: {
  label: string
  checked: boolean
  onChange: (value: boolean) => void
}) {
  return (
    <button className="toggle" role="switch" aria-checked={checked} onClick={() => onChange(!checked)}>
      {label}
      <span className="knob" />
    </button>
  )
}

export function RatioPicker({ value, onChange }: { value: Ratio; onChange: (v: Ratio) => void }) {
  return (
    <div className="choices ratios">
      {formats.map((r) => (
        <button key={r} aria-pressed={r === value} onClick={() => onChange(r)}>
          <i style={{ aspectRatio: r.replace(':', '/'), height: r === '16:9' ? 13 : 21 }} />
          <span>{r}</span>
          <small>
            {
              {
                '16:9': tr('横屏', 'Landscape'),
                '9:16': tr('竖屏', 'Vertical'),
                '1:1': tr('方形', 'Square'),
                '4:5': tr('竖版', 'Portrait'),
              }[r]
            }
          </small>
        </button>
      ))}
    </div>
  )
}

export function Menu({
  button,
  label,
  children,
  align = 'right',
  className = '',
  above = false,
}: {
  button: ReactNode
  label: string
  children: ReactNode
  align?: 'right' | 'left'
  className?: string
  above?: boolean
}) {
  const el = useRef<HTMLDivElement>(null)
  const [open, setOpen] = useState(false)
  useEffect(() => {
    if (!open) return
    const hide = (e: Event) => {
      if (!el.current?.contains(e.target as Node)) setOpen(false)
    }
    const keys = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false)
        el.current?.querySelector('button')?.focus()
      }
    }
    document.addEventListener('pointerdown', hide)
    document.addEventListener('focusin', hide)
    document.addEventListener('keydown', keys)
    return () => {
      document.removeEventListener('pointerdown', hide)
      document.removeEventListener('focusin', hide)
      document.removeEventListener('keydown', keys)
    }
  }, [open])
  return (
    <div className="menu" ref={el}>
      <button
        className={className}
        aria-label={label}
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        title={label}
      >
        {button}
      </button>
      {open && (
        <div className={'menu-list ' + align + (above ? ' above' : '')} onClick={() => setOpen(false)}>
          {children}
        </div>
      )}
    </div>
  )
}

export function MiniSelect({
  value,
  label,
  options,
  onChange,
  children,
  order,
}: {
  value: string
  label: string
  options: Record<string, string>
  order?: string[]
  onChange: (value: string) => void
  children?: ReactNode
}) {
  return (
    <label className="mini-select" title={label}>
      {children}
      {options[value]}
      <ChevronDown size={14} />
      <select value={value} onChange={(e) => onChange(e.target.value)} aria-label={label}>
        {(order ?? Object.keys(options)).map((value) => (
          <option key={value} value={value}>
            {options[value]}
          </option>
        ))}
      </select>
    </label>
  )
}

export function NameDialog({
  heading,
  initial,
  submit,
  close,
}: {
  heading: string
  initial: string
  submit: (s: string) => void
  close: () => void
}) {
  const [title, setTitle] = useState(initial)
  return (
    <Dialog
      size="compact"
      title={heading}
      close={close}
      footer={
        <>
          <button className="subtle" onClick={close}>
            {tr('取消', 'Cancel')}
          </button>
          <button className="primary" disabled={!title.trim()} type="submit" form="project-name">
            <Check />
            {tr('确定', 'Save')}
          </button>
        </>
      }
    >
      <form
        id="project-name"
        onSubmit={(e) => {
          e.preventDefault()
          if (title.trim()) submit(title.trim())
        }}
      >
        <label className="field">
          {tr('视频标题', 'Video title')}
          <input
            autoFocus
            required
            value={title}
            maxLength={40}
            onFocus={(e) => e.target.select()}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={tr('给这段旅程起个名字', 'Name your trip')}
          />
        </label>
        <p className="muted fine">
          {tr('标题会出现在片头和片尾。', 'The title appears at the beginning and end of your video.')}
        </p>
      </form>
    </Dialog>
  )
}
