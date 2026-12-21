// Movimento de um corpo leve em volta de uma massa esférica sem rotação.
//
// Usa a geodésica exata de Schwarzschild, na forma
//   d²x/dτ² = −GM x/r³ · (1 + 3h²/(c²r²)),   h = momento angular por massa,
// que longe de um buraco negro é a gravidade de Newton. O relógio é o de quem
// olha de longe: perto do horizonte a pedra parece desacelerar até parar.
//
// Unidades: km, segundos, km/s. Velocidades são as medidas por alguém parado ali.

export const C = 299792.458
const GM_SOL = 1.32712440018e11

export const gmDe = (massaSois: number) => massaSois * GM_SOL
export const rsDe = (gm: number) => (2 * gm) / (C * C)

/** Posição e velocidade por tempo próprio da pedra. */
export interface Pedra { x: number; y: number; ux: number; uy: number }
export type Destino = 'livre' | 'caiu' | 'engolida'

/** Velocidade de órbita circular em `r`, ou null onde não existe nenhuma. */
export const vCircular = (r: number, gm: number) => (r > 1.5 * rsDe(gm) ? Math.sqrt(gm / (r - rsDe(gm))) : null)
export const vEscape = (r: number, gm: number) => Math.sqrt((2 * gm) / r)

/** Segundos de uma volta em círculo a `r` do centro. */
export const periodo = (r: number, gm: number) => 2 * Math.PI * Math.sqrt(r ** 3 / gm)

/**
 * Quem sai de `r` de lado, com velocidade `v`, chega até que distância do centro do outro
 * lado? Menor que `r` se for lento, maior se for rápido, Infinity se escapar e null se nada
 * impedir a queda até o centro, o que só existe em volta de um buraco negro.
 */
export function outraPonta(r: number, v: number, gm: number): number | null {
  if (v >= vEscape(r, gm)) return Infinity
  // Em u = 1/r, os extremos são as raízes de a·u² − b·u + d = 0, além do ponto de partida.
  const rs = rsDe(gm), h2 = (r * v) ** 2 / (C * C - v * v), f = 1 - rs / r
  const a = rs * h2, b = h2 * f, d = rs - (h2 * f) / r
  const delta = b * b - 4 * a * d
  return delta < 0 ? null : (b + Math.sqrt(delta)) / (2 * d)
}

/** `angulo` em graus: 0 = para o centro, 90 = de lado, 180 = para fora. */
export function lancar(x: number, y: number, v: number, angulo: number, gm: number): Pedra {
  const r = Math.hypot(x, y), a = (angulo * Math.PI) / 180
  const gama = 1 / Math.sqrt(1 - (v / C) ** 2)
  const ur = -v * Math.cos(a) * gama * Math.sqrt(1 - rsDe(gm) / r)
  const ut = v * Math.sin(a) * gama
  return { x, y, ux: (ur * x - ut * y) / r, uy: (ur * y + ut * x) / r }
}

/**
 * Lança da direita para a esquerda, qualquer que seja o ponto. O fator em `y` compensa a
 * distância esticada perto de um buraco negro, para a pedra sair reta também na tela.
 */
export function lancarParaEsquerda(x: number, y: number, v: number, gm: number): Pedra {
  const estica = Math.sqrt(1 - rsDe(gm) / Math.hypot(x, y))
  return lancar(x, y, v, (Math.atan2(y * estica, x) * 180) / Math.PI, gm)
}

function partes(p: Pedra, gm: number) {
  const r = Math.hypot(p.x, p.y)
  return { r, f: 1 - rsDe(gm) / r, ur: (p.x * p.ux + p.y * p.uy) / r, ut: (p.x * p.uy - p.y * p.ux) / r }
}

export function velocidade(p: Pedra, gm: number): number {
  const { f, ur, ut } = partes(p, gm)
  const u2 = (ur * ur) / Math.max(f, 1e-9) + ut * ut
  return Math.sqrt(u2 / (1 + u2 / (C * C)))
}

/** Energia por massa, em unidades de c². Maior ou igual a 1: a pedra escapa. */
export function energia(p: Pedra, gm: number): number {
  const { f, ur, ut } = partes(p, gm)
  return Math.sqrt((ur / C) ** 2 + f * (1 + (ut / C) ** 2))
}

function passo(p: Pedra, h: number, gm: number, k: number) {
  const ac = (x: number, y: number) => {
    const r2 = x * x + y * y
    return (-gm / (r2 * Math.sqrt(r2))) * (1 + k / r2)
  }
  const { x, y, ux, uy } = p
  const a1 = ac(x, y), ax1 = a1 * x, ay1 = a1 * y
  const x2 = x + (h / 2) * ux, y2 = y + (h / 2) * uy, ux2 = ux + (h / 2) * ax1, uy2 = uy + (h / 2) * ay1
  const a2 = ac(x2, y2), ax2 = a2 * x2, ay2 = a2 * y2
  const x3 = x + (h / 2) * ux2, y3 = y + (h / 2) * uy2, ux3 = ux + (h / 2) * ax2, uy3 = uy + (h / 2) * ay2
  const a3 = ac(x3, y3), ax3 = a3 * x3, ay3 = a3 * y3
  const x4 = x + h * ux3, y4 = y + h * uy3, ux4 = ux + h * ax3, uy4 = uy + h * ay3
  const a4 = ac(x4, y4)
  p.x = x + (h / 6) * (ux + 2 * ux2 + 2 * ux3 + ux4)
  p.y = y + (h / 6) * (uy + 2 * uy2 + 2 * uy3 + uy4)
  p.ux = ux + (h / 6) * (ax1 + 2 * ax2 + 2 * ax3 + a4 * x4)
  p.uy = uy + (h / 6) * (ay1 + 2 * ay2 + 2 * ay3 + a4 * y4)
}

/** Avança a pedra por `dt` segundos. `raioEm` dá a superfície em cada ângulo. */
export function avancar(p: Pedra, dt: number, gm: number, raioEm: (angulo: number) => number, buraco: boolean): Destino {
  const rs = rsDe(gm)
  const k = (3 * (p.x * p.uy - p.y * p.ux) ** 2) / (C * C)
  const chegou = (r: number) => (buraco ? r <= 1.01 * rs : r <= raioEm(Math.atan2(p.y, p.x)))
  const fim = buraco ? 'engolida' : 'caiu'
  for (let i = 0; dt > 0 && i < 200000; i++) {
    const { r, f, ur } = partes(p, gm)
    if (chegou(r)) return fim
    const ritmo = energia(p, gm) / f // segundos de longe por segundo da pedra
    let h = 0.03 * Math.min(Math.sqrt((r * r * r) / gm), r / (Math.hypot(p.ux, p.uy) + 1e-30))
    if (buraco && ur < 0) h = Math.min(h, (0.1 * (r - rs)) / -ur)
    h = Math.min(h, dt / ritmo)
    passo(p, h, gm, k)
    dt -= h * ritmo
    if (h * ritmo < 1e-12 * dt) break
  }
  return chegou(Math.hypot(p.x, p.y)) ? fim : 'livre'
}

/** Caminho futuro, como lista x0, y0, x1, y1… */
export function prever(
  p: Pedra, gm: number, raioEm: (angulo: number) => number, buraco: boolean, tempo: number, pontos: number,
): number[] {
  const q = { ...p }
  const saida = [q.x, q.y]
  for (let i = 0; i < pontos; i++) {
    const destino = avancar(q, tempo / pontos, gm, raioEm, buraco)
    saida.push(q.x, q.y)
    if (destino !== 'livre') break
  }
  return saida
}

/** Segundos simulados por segundo na tela: uma volta a 5 raios do centro leva 5 s. */
export const escalaDeTempo = (raioKm: number, gm: number) => periodo(5 * raioKm, gm) / 5

/**
 * A pedra tem energia para nunca mais voltar? É `energia >= 1` reescrita sem subtrair
 * de c², porque num asteroide a diferença seria pequena demais para os números do computador.
 */
export function escapa(p: Pedra, gm: number): boolean {
  const { r, ur, ut } = partes(p, gm)
  const queda = gm / r
  return (ur * ur + ut * ut) / 2 - queda * (1 + (ut / C) ** 2) > -1e-3 * queda
}

// ---------- controle de velocidade ----------
export const V_MAX = 0.999 * C
const K = 1.2 // quanto a primeira parte se curva: 0 seria uma reta
const curva = (t: number) => Math.expm1(K * t) / Math.expm1(K)
const curvaInversa = (y: number) => Math.log1p(y * Math.expm1(K)) / K
/** Crescimento no fim da primeira metade: a segunda começa com ele, para não haver tranco. */
const EMBALO = (K * Math.exp(K)) / Math.expm1(K)

/**
 * Velocidade na posição `t` (0 a 1) do controle: parada em 0, 99,9% da luz em 1. `vRef` é a
 * velocidade de órbita perto do corpo. A primeira metade sobe de leve até o dobro dela, onde
 * a gravidade ainda decide o caminho. A segunda acelera cada vez mais e só dispara perto da
 * luz. Num buraco negro as órbitas já são quase tão rápidas quanto a luz, e a curva leve basta.
 */
export function daRegua(t: number, vRef: number): number {
  const meio = 2 * vRef
  if (meio > 0.04 * C) return V_MAX * curva(t)
  if (t <= 0.5) return meio * curva(2 * t)
  const s = 2 * t - 1
  return meio * Math.exp(EMBALO * s + (Math.log(V_MAX / meio) - EMBALO) * s * s)
}

/** Posição do controle em que fica a velocidade `v`. */
export function naRegua(v: number, vRef: number): number {
  const meio = 2 * vRef
  if (meio > 0.04 * C) return curvaInversa(v / V_MAX)
  if (v <= meio) return curvaInversa(v / meio) / 2
  const b = Math.log(V_MAX / meio) - EMBALO
  return 0.5 + (Math.sqrt(EMBALO ** 2 + 4 * b * Math.log(v / meio)) - EMBALO) / (4 * b)
}

/** Velocidade escolhida em `t`. Encostado numa das marcas, o controle encaixa no valor exato dela. */
export const noControle = (t: number, vRef: number, ...marcas: number[]) =>
  marcas.find((v) => Math.abs(t - naRegua(v, vRef)) < 0.006) ?? daRegua(t, vRef)

/**
 * Ritmo do tempo que deixa ver uma pedra lançada a `v`. Até 400 pixels por segundo nada muda;
 * acima disso o tempo desacelera, e a mais rápida possível cruza a tela a no máximo 1.000.
 */
export function ritmoVisivel(v: number, kmPorPx: number, ritmo: number): number {
  const naTela = (v * ritmo) / kmPorPx
  if (naTela <= 400) return ritmo
  const topo = (V_MAX * ritmo) / kmPorPx
  return ritmo * Math.min(1, (400 + (600 * Math.log(naTela / 400)) / Math.log(topo / 400)) / naTela)
}
