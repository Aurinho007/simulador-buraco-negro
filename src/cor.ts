// Cor visível de um corpo negro: lei de Planck × sensibilidade do olho (CIE 1931,
// ajuste de Wyman et al. 2013), convertida para sRGB linear.

const lobo = (x: number, a: number, mu: number, s1: number, s2: number) =>
  a * Math.exp(-0.5 * ((x - mu) / (x < mu ? s1 : s2)) ** 2)

const X = (l: number) =>
  lobo(l, 1.056, 599.8, 37.9, 31) + lobo(l, 0.362, 442, 16, 26.7) + lobo(l, -0.065, 501.1, 20.4, 26.2)
const Y = (l: number) => lobo(l, 0.821, 568.8, 46.9, 40.5) + lobo(l, 0.286, 530.9, 16.3, 31.1)
const Z = (l: number) => lobo(l, 1.217, 437, 11.8, 36) + lobo(l, 0.681, 459, 26, 13.8)

export type RGB = [number, number, number]

/** rgb linear normalizado (maior canal = 1) e logaritmo do brilho visível. */
export function corDoCorpoNegro(T: number): { rgb: RGB; lnBrilho: number } {
  // Fatora o expoente em 555 nm para não perder precisão em corpos frios.
  const C2 = 1.4388e7 // nm·K
  const ref = C2 / (555 * T)
  let x = 0, y = 0, z = 0
  for (let l = 380; l <= 780; l += 5) {
    const e = C2 / (l * T)
    const b = (555 / l) ** 5 * Math.exp(ref - e) / -Math.expm1(-e)
    x += b * X(l); y += b * Y(l); z += b * Z(l)
  }
  const rgb = [
    3.2406 * x - 1.5372 * y - 0.4986 * z,
    -0.9689 * x + 1.8758 * y + 0.0415 * z,
    0.0557 * x - 0.204 * y + 1.057 * z,
  ].map((c) => Math.max(0, c))
  const m = Math.max(...rgb)
  return { rgb: rgb.map((c) => c / m) as RGB, lnBrilho: Math.log(y) - ref }
}

export const css = (rgb: RGB, a = 1) => {
  const s = rgb.map((c) => Math.round(255 * (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055)))
  return `rgb(${s[0]} ${s[1]} ${s[2]} / ${a})`
}
