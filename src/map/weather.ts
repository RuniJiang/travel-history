import { ease, type Ctx, flare } from './ink'

// Deterministic particles and lighting keep scrubbing, playback and encoding in sync.
export function blossom(ctx: Ctx, w: number, h: number, u: number, time: number, fade: number) {
  ctx.save()
  ctx.globalAlpha *= fade * ease((u - 0.2) / 0.37)
  for (let i = 0; i < 29; i++) {
    const t = time + i * 7.8
    const x = (0.61 + 0.44 * ((i * 0.487) % 1)) * w - 29 * Math.sin(t * 1.3) - u * 54
    const y = ((((i * 0.727) % 1) + u * 0.41) % 1) * h
    const r = 4.1 + (3.4 * (Math.cos(i * 9.67) + 1)) / 2
    ctx.save()
    ctx.translate(x, y)
    ctx.rotate(t * 1.36)
    ctx.scale(r, r * (0.55 + Math.abs(Math.cos(t * 1.72)) * 0.52))
    ctx.fillStyle = i % 2 ? '#fcaebb' : '#ffe0e2'
    ctx.strokeStyle = '#ca7a89'
    ctx.lineWidth = 0.17
    ctx.beginPath()
    ctx.moveTo(0, 1.22)
    ctx.bezierCurveTo(-1.2, 0.32, -1.12, -1.42, -0.27, -1.26)
    ctx.lineTo(0.03, -0.91)
    ctx.lineTo(0.28, -1.28)
    ctx.bezierCurveTo(1.15, -1.24, 1.09, 0.67, 0, 1.22)
    ctx.fill()
    ctx.stroke()
    ctx.restore()
  }
  ctx.restore()
}

export function nightTrain(ctx: Ctx, w: number, h: number, u: number, time: number, fade: number) {
  const dusk = ease((u - 0.14) / 0.31),
    night = ease((u - 0.28) / 0.34)
  if (!dusk) return
  ctx.save()
  ctx.globalAlpha *= dusk * fade
  const grad = ctx.createLinearGradient(0, 0, w * 0.17, h)
  grad.addColorStop(0, 'rgba(45,53,123,.52)')
  grad.addColorStop(0.62, 'rgba(124,87,152,.36)')
  grad.addColorStop(1, 'rgba(251,168,108,.58)')
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, w, h)
  ctx.globalAlpha *= night
  ctx.fillStyle = 'rgba(21,42,97,.49)'
  ctx.fillRect(0, 0, w, h)
  for (let i = 0; i < 54; i++) {
    const x = ((i * 0.618) % 1) * w,
      y = ((i * 0.1278) % 1) * h
    const pulse = 0.35 + 0.32 * (1 + Math.sin(time * 2.4 + i * 3.1))
    ctx.save()
    ctx.globalAlpha *= pulse
    if (i % 8 === 0) flare(ctx, x, y, 8 + pulse * 4, '#ffe6a2')
    else {
      ctx.fillStyle = '#fff6d3'
      ctx.beginPath()
      ctx.arc(x, y, 1.5 + 1.4 * pulse, 0, 2 * Math.PI)
      ctx.fill()
    }
    ctx.restore()
  }
  ctx.translate(w * 0.814, h * 0.292 - 18 * night)
  ctx.rotate(-0.24)
  ctx.beginPath()
  ctx.moveTo(5, -31)
  ctx.bezierCurveTo(-51, -17, -19, 58, 29, 24)
  ctx.bezierCurveTo(-1, 24, -12, -11, 5, -31)
  ctx.fillStyle = '#ffe9a7'
  ctx.fill()
  ctx.strokeStyle = '#504558'
  ctx.lineWidth = 2
  ctx.stroke()
  ctx.restore()
}
