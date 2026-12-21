import { M_COLAPSO, M_GIGANTE, M_HIDROGENIO, M_INICIAL, M_REDONDO, M_TERRA } from './fisica.ts'

// O seletor vai de 0 a 1. Cada passo multiplica a massa, porque o fim é 5 septilhões
// de vezes o começo. Os trechos com mais mudanças ganham mais espaço na régua.
// O colapso é exatamente o ponto 1: nada antes dele vira buraco negro.
const ANCORAS: [number, number][] = ([
  [0, M_INICIAL],
  [0.2, M_REDONDO],
  [0.36, M_TERRA],
  [0.5, M_GIGANTE],
  [0.6, M_HIDROGENIO],
  [0.72, 1],
  [0.86, 100],
  [1, M_COLAPSO],
] as [number, number][]).map(([u, m]) => [u, Math.log10(m)])

/** Massa, em sóis, no ponto `u` do seletor. */
export function massaEm(u: number): number {
  if (u >= 1) return M_COLAPSO
  let i = 1
  while (ANCORAS[i][0] < u) i++
  const [u0, l0] = ANCORAS[i - 1], [u1, l1] = ANCORAS[i]
  return 10 ** (l0 + ((l1 - l0) * (Math.max(0, u) - u0)) / (u1 - u0))
}

/** Última posição do seletor antes do fim. */
export const PASSOS = 1000
export const paraPasso = (u: number) => (u >= 1 ? PASSOS : Math.min(PASSOS - 1, Math.round(u * PASSOS)))

/** Clicar direto no último ponto leva ao buraco negro na hora; chegar aos poucos mostra o colapso. */
export const pulaColapso = (de: number, para: number, clique: boolean) => clique && para >= 1 && para - de > 0.02

/**
 * Liga a régua de massa. Mexer nela muda a massa na hora; `clique` diz se foi o primeiro
 * toque num ponto, e não a continuação de um arraste.
 */
export function ligarRegua(seletor: HTMLInputElement, irPara: (u: number, clique: boolean) => void) {
  let primeiro = true
  seletor.addEventListener('input', () => {
    irPara(Number(seletor.value) / PASSOS, primeiro)
    primeiro = false
  })
  for (const ev of ['pointerdown', 'change'] as const) seletor.addEventListener(ev, () => (primeiro = true))
}
