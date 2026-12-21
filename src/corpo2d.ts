import { corDoCorpoNegro, css, type RGB } from './cor.ts'
import { M_TERRA, corpo } from './fisica.ts'
import { corAparente } from './regua.ts'

const suave = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}
const tom = (c: RGB, k: number) => css(c.map((v) => Math.min(1, v * k)) as RGB)

/** Contorno relativo ao raio médio: torto nos asteroides, 1 em corpos redondos. */
export function contorno(angulo: number, massa: number): number {
  const f = 1 - suave(-6, -3.9, Math.log10(massa / M_TERRA))
  if (f < 0.001) return 1
  return 1 + f * (0.15 * Math.sin(2 * angulo + 0.6) + 0.085 * Math.sin(3 * angulo + 2.1) + 0.045 * Math.sin(5 * angulo + 0.4))
}

// Crateras e manchas fixas: x, y e raio, em raios do corpo.
const CRATERAS = [[-0.32, -0.28, 0.2], [0.34, 0.12, 0.26], [-0.18, 0.42, 0.15], [0.12, -0.52, 0.12], [-0.6, 0.12, 0.11], [0.52, -0.4, 0.09], [0.08, 0.02, 0.08]]
const TERRAS = [[-0.35, -0.3, 0.42], [0.42, 0.28, 0.46], [-0.3, 0.55, 0.26], [0.35, -0.62, 0.2]]
const FAIXAS = [[-0.72, 0.16, 0.8], [-0.4, 0.13, 1.16], [-0.14, 0.17, 0.74], [0.16, 0.1, 1.2], [0.36, 0.17, 0.82], [0.68, 0.14, 1.1]]

/** Corpo em traço chapado, centrado na origem, com raio `r` em pixels. */
export function desenharCorpo(c: CanvasRenderingContext2D, massa: number, r: number, temperatura?: number) {
  const T = temperatura ?? corpo(massa).temperaturaK
  const cor = temperatura ? corDoCorpoNegro(temperatura).rgb : corAparente(massa)
  const terras = Math.log10(massa / M_TERRA)
  const luz = suave(1100, 2700, T)

  if (luz > 0) {
    const g = c.createRadialGradient(0, 0, r * 0.95, 0, 0, r * 3.2)
    g.addColorStop(0, css(cor, 0.5 * luz))
    g.addColorStop(0.3, css(cor, 0.14 * luz))
    g.addColorStop(1, css(cor, 0))
    c.fillStyle = g
    c.beginPath()
    c.arc(0, 0, r * 3.2, 0, 2 * Math.PI)
    c.fill()
  }

  c.save()
  const borda = (dx: number, dy: number, escala: number) => {
    for (let i = 0; i < 90; i++) {
      const a = (i / 90) * 2 * Math.PI, k = r * escala * contorno(a, massa)
      c[i ? 'lineTo' : 'moveTo'](dx + k * Math.cos(a), dy + k * Math.sin(a))
    }
    c.closePath()
  }
  c.beginPath()
  borda(0, 0, 1)
  c.fillStyle = css(cor)
  c.fill()
  c.clip()

  const manchas = (lista: number[][], k: number, alfa: number) => {
    if (alfa < 0.01) return
    c.globalAlpha = alfa
    c.fillStyle = tom(cor, k)
    for (const [x, y, s] of lista) {
      c.beginPath()
      c.arc(x * r, y * r, s * r, 0, 2 * Math.PI)
      c.fill()
    }
    c.globalAlpha = 1
  }
  manchas(TERRAS, 0.55, suave(-2.2, -0.8, terras) * (1 - suave(0.2, 0.7, terras)))
  manchas(CRATERAS, 0.62, 1 - suave(-1.8, -0.4, terras))

  const faixas = suave(0, 0.7, terras) * (1 - luz)
  if (faixas > 0.01) {
    c.globalAlpha = faixas
    for (const [y, h, k] of FAIXAS) {
      c.fillStyle = tom(cor, k)
      c.fillRect(-r, (y - h / 2) * r, 2 * r, h * r)
    }
    c.globalAlpha = 1
  }
  if (luz < 1) {
    // Lado de sombra: o corpo menos o próprio contorno deslocado para a luz.
    c.fillStyle = `rgb(0 0 0 / ${0.36 * (1 - luz)})`
    c.beginPath()
    c.rect(-2 * r, -2 * r, 4 * r, 4 * r)
    borda(-r * 0.24, -r * 0.18, 1.02)
    c.fill('evenodd')
  }
  c.restore()
}

/** Buraco negro visto de cima: horizonte, anel de luz e última órbita estável. */
export function desenharBuraco(c: CanvasRenderingContext2D, r: number, alfa: number) {
  const g = c.createRadialGradient(0, 0, r, 0, 0, r * 1.9)
  g.addColorStop(0, 'rgb(190 206 255 / 0.55)')
  g.addColorStop(0.25, 'rgb(150 172 255 / 0.16)')
  g.addColorStop(1, 'rgb(150 172 255 / 0)')
  c.fillStyle = g
  c.beginPath()
  c.arc(0, 0, r * 1.9, 0, 2 * Math.PI)
  c.fill()
  c.fillStyle = '#000'
  c.strokeStyle = '#dfe6ff'
  c.lineWidth = 1.5
  c.beginPath()
  c.arc(0, 0, r, 0, 2 * Math.PI)
  c.fill()
  c.stroke()

  c.globalAlpha = alfa
  c.strokeStyle = 'rgb(223 230 255 / 0.45)'
  c.lineWidth = 1
  c.setLineDash([3, 6])
  c.beginPath()
  c.arc(0, 0, 3 * r, 0, 2 * Math.PI)
  c.stroke()
  c.setLineDash([])
  c.fillStyle = 'rgb(223 230 255 / 0.8)'
  c.font = "400 13px 'Archivo Variable', system-ui, sans-serif"
  c.textAlign = 'center'
  c.fillText('Última órbita estável', 0, -3 * r - 9)
  c.globalAlpha = 1
}
