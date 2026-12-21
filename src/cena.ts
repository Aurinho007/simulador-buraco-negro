import { corDoCorpoNegro } from './cor.ts'
import { FRAGMENTO, VERTICE } from './shader.ts'

export const FOCO = 2.2

export interface Quadro {
  centro: [number, number] // px CSS, origem no topo
  meia: number // px CSS por unidade de p
  tempo: number
  camera: Float32Array
  buraco: boolean
  valores: Record<string, number>
}

/** Desenha tudo em um único shader de tela cheia. */
export class Cena {
  private gl: WebGL2RenderingContext
  private u = new Map<string, WebGLUniformLocation | null>()
  private prog!: WebGLProgram
  private escala = 1
  private media = 16
  private espera = 0
  private canvas: HTMLCanvasElement

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas
    const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' })
    if (!gl) throw new Error('WebGL 2 indisponível')
    this.gl = gl
    this.preparar()
    canvas.addEventListener('webglcontextlost', (e) => e.preventDefault())
    canvas.addEventListener('webglcontextrestored', () => this.preparar())
  }

  private preparar() {
    const gl = this.gl
    const prog = (this.prog = gl.createProgram()!)
    for (const [tipo, fonte] of [[gl.VERTEX_SHADER, VERTICE], [gl.FRAGMENT_SHADER, FRAGMENTO]] as const) {
      const s = gl.createShader(tipo)!
      gl.shaderSource(s, fonte)
      gl.compileShader(s)
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost())
        throw new Error(gl.getShaderInfoLog(s) ?? 'shader')
      gl.attachShader(prog, s)
    }
    gl.linkProgram(prog)
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS) && !gl.isContextLost())
      throw new Error(gl.getProgramInfoLog(prog) ?? 'programa')
    gl.useProgram(prog)
    gl.bindVertexArray(gl.createVertexArray())
    this.u.clear()

    const N = 1024
    const dados = new Float32Array(N * 4)
    for (let i = 0; i < N; i++) {
      const { rgb, lnBrilho } = corDoCorpoNegro(10 ** (2 + (5 * (i + 0.5)) / N))
      dados.set([...rgb, lnBrilho], i * 4)
    }
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture())
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, N, 1, 0, gl.RGBA, gl.FLOAT, dados)
    for (const [k, v] of [
      [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR],
      [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE],
    ]) gl.texParameteri(gl.TEXTURE_2D, k, v)
  }

  private loc(nome: string) {
    if (!this.u.has(nome)) this.u.set(nome, this.gl.getUniformLocation(this.prog, nome))
    return this.u.get(nome)!
  }

  /** Baixa ou sobe a resolução para manter a animação fluida. */
  ajustarQualidade(ms: number) {
    if (ms > 250) return // aba voltou do segundo plano
    this.media += (ms - this.media) * 0.06
    if (++this.espera < 45) return
    const nova =
      this.media > 24 ? Math.max(0.4, this.escala * 0.82)
      : this.media < 17.5 && this.escala < 1 ? Math.min(1, this.escala * 1.08)
      : this.escala
    if (nova !== this.escala) this.escala = nova
    this.espera = 0
  }

  desenhar(q: Quadro) {
    const gl = this.gl
    const dpr = Math.min(window.devicePixelRatio || 1, 2) * this.escala
    const w = Math.max(1, Math.round(this.canvas.clientWidth * dpr))
    const h = Math.max(1, Math.round(this.canvas.clientHeight * dpr))
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w
      this.canvas.height = h
    }
    gl.viewport(0, 0, w, h)
    gl.uniform2f(this.loc('uCentro'), q.centro[0] * dpr, h - q.centro[1] * dpr)
    gl.uniform1f(this.loc('uMeia'), q.meia * dpr)
    gl.uniform1f(this.loc('uTempo'), q.tempo)
    gl.uniformMatrix3fv(this.loc('uCamera'), false, q.camera)
    gl.uniform1f(this.loc('uBuraco'), q.buraco ? 1 : 0)
    for (const k in q.valores) gl.uniform1f(this.loc(k), q.valores[k])
    gl.drawArrays(gl.TRIANGLES, 0, 3)
  }
}
