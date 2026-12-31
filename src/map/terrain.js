// A small, repeating repertory of brush strokes. The motifs are decoration,
// clipped to the detailed land outline. They do not denote mapped landmarks.
function scatter(ctx, width, height, cell, seed, paint) {
  const rand = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
  for (let i = 0; i < width / cell + 1; i++)
    for (let j = 0; j < height / cell + 1; j++) {
      const x = cell * (i + rand() * 0.78 - 0.32),
        y = cell * (j + rand() * 0.78 - 0.32)
      ctx.save()
      ctx.translate(x, y)
      const size = 0.65 + 0.55 * rand()
      ctx.scale(size, size)
      ctx.rotate(rand() * 0.32 - 0.16)
      paint(rand())
      ctx.restore()
    }
}

function pine(ctx, x, y, size, ink) {
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(size, size)
  ctx.fillStyle = ink
  ctx.strokeStyle = ink
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.moveTo(0, 0)
  ctx.lineTo(0, -8)
  ctx.stroke()
  ctx.beginPath()
  ctx.moveTo(-7, -5)
  ctx.lineTo(-2, -14)
  ctx.lineTo(-5, -13)
  ctx.lineTo(0, -24)
  ctx.lineTo(6, -13)
  ctx.lineTo(3, -14)
  ctx.lineTo(8, -5)
  ctx.quadraticCurveTo(-1, -3, -7, -5)
  ctx.fill()
  ctx.restore()
}

export function landInk(ctx, w, h, style, opacity) {
  ctx.save()
  ctx.globalAlpha *= opacity
  ctx.strokeStyle = style.coastInk
  ctx.lineWidth = 2
  scatter(ctx, w, h, 84, 34754, (kind) => {
    ctx.beginPath()
    if (kind < 0.22) {
      pine(ctx, -5, 3, 0.7, style.coastInk)
      pine(ctx, 7, 4, 0.94, style.coastInk)
    } else if (kind < 0.8) {
      ctx.moveTo(-6, 1)
      ctx.quadraticCurveTo(-7, -3, -10, -4)
      ctx.moveTo(-1, 0)
      ctx.quadraticCurveTo(-2, -5, 0, -8)
      ctx.moveTo(4, 1)
      ctx.quadraticCurveTo(5, -3, 9, -4)
    } else {
      ctx.moveTo(-13, -1)
      ctx.quadraticCurveTo(-6, -11, 2, -1)
      ctx.moveTo(0, -5)
      ctx.quadraticCurveTo(7, -14, 15, -1)
      ctx.moveTo(-1, 4)
      ctx.lineTo(10, 4)
    }
    ctx.stroke()
  })
  ctx.restore()
}

export function seaInk(ctx, w, h, style, opacity) {
  ctx.save()
  ctx.globalAlpha *= opacity
  ctx.strokeStyle = style.waveInk
  ctx.lineWidth = 2.2
  scatter(ctx, w, h, 75, 14347, (kind) => {
    ctx.beginPath()
    ctx.moveTo(-14, 0)
    ctx.quadraticCurveTo(-9, -6, -3, 0)
    ctx.quadraticCurveTo(2, 6, 9, 0)
    if (kind < 0.4) ctx.quadraticCurveTo(14, -5, 20, 0)
    if (kind > 0.77) {
      ctx.moveTo(-6, 7)
      ctx.quadraticCurveTo(2, 13, 9, 7)
    }
    ctx.stroke()
  })
  ctx.restore()
}
