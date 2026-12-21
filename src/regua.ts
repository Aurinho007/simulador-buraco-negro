import { corDoCorpoNegro, css, type RGB } from './cor.ts'
import { massaEm } from './escala.ts'
import { M_TERRA, corpo } from './fisica.ts'

/** Metade da largura do cursor nativo: o trilho útil começa e termina aí. */
export const FOLGA = 12

const ROCHA: RGB = [0.27, 0.25, 0.23]
const AREIA: RGB = [0.36, 0.25, 0.165]
const NUVENS: RGB = [0.38, 0.46, 0.49]
const suave = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

const misturar = (a: RGB, b: RGB, t: number) => a.map((c, i) => c + (b[i] - c) * t) as RGB

/** Cor com que o corpo é visto: luz refletida quando frio, luz própria quando quente. */
export function corAparente(massa: number): RGB {
  const T = corpo(massa).temperaturaK
  const terras = Math.log10(massa / M_TERRA)
  const fria = misturar(misturar(ROCHA, AREIA, suave(-2.2, -0.6, terras)), NUVENS, suave(0, 0.8, terras))
  const forca = 1 - 0.45 * suave(200, 900, T) + 0.45 * suave(1100, 2600, T)
  return misturar(fria, corDoCorpoNegro(Math.max(T, 1400)).rgb, suave(500, 2200, T))
    .map((c) => c * Math.min(1, forca)) as RGB
}

/** Silhueta do tamanho e da cor do corpo em cada massa, revelada conforme se avança. */
export class Regua {
  private ctx: CanvasRenderingContext2D
  private chave = ''
  private canvas: HTMLCanvasElement

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas
    this.ctx = canvas.getContext('2d')!
  }

  /** `visto` é o ponto mais alto já alcançado; `atual`, o de agora (de 0 a 1). */
  desenhar(atual: number, visto: number, colapsou: boolean) {
    const w = this.canvas.clientWidth, h = this.canvas.clientHeight
    const dpr = window.devicePixelRatio || 1
    const chave = [w, h, dpr, atual.toFixed(4), visto.toFixed(4), colapsou].join()
    if (chave === this.chave || !w) return
    this.chave = chave
    this.canvas.width = Math.round(w * dpr)
    this.canvas.height = Math.round(h * dpr)
    const c = this.ctx
    c.setTransform(dpr, 0, 0, dpr, 0, 0)
    c.clearRect(0, 0, w, h)
    const util = w - 2 * FOLGA
    const n = Math.floor(util / 6)
    // O último ponto é o buraco negro; as barras param um pouco antes dele.
    for (let i = 0; i <= n - 2; i++) {
      const u = i / n
      const x = FOLGA + util * u
      let alt = 5
      let cor = 'rgb(255 255 255 / 0.32)'
      if (u <= visto + 1e-6) {
        const massa = massaEm(u)
        alt = 6 + (50 * (Math.log10(corpo(massa).raioKm) + 0.61)) / 11.52
        cor = css(corAparente(massa), u <= atual + 1e-6 ? 1 : 0.4)
      }
      c.fillStyle = cor
      c.fillRect(x - 1.5, (h - alt) / 2, 3, alt)
    }
    c.beginPath()
    c.arc(w - FOLGA, h / 2, 5, 0, 2 * Math.PI)
    c.lineWidth = colapsou ? 2.5 : 1.5
    c.strokeStyle = colapsou ? '#c9d4ff' : 'rgb(255 255 255 / 0.6)'
    c.stroke()
  }
}
