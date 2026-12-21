// Modelo físico do corpo em função apenas da massa (em massas solares).
//
// até 0,001 sol   : corpos medidos do Sistema Solar (Bennu, Eros, Lutécia, Vesta, Lua,
//                   Marte, Terra, Netuno, Saturno e Júpiter), só como âncoras de tamanho
// 0,002 a 0,1 sol : modelos COND de Baraffe et al. (2003), idade de 5 bilhões de anos
// 0,12 a 59 sóis  : sequência principal, tabela de Pecaut & Mamajek
// 100 sóis        : extrapolação da sequência principal
// > 300 sóis      : protoestrela supergigante alimentada muito rápido (> 0,04 sol/ano),
//                   R = 2600 R☉ (M/100)^½ e 5.000 K, Hosokawa et al. (2012, 2013)
// colapso         : instabilidade da relatividade geral, 150 a 330 mil sóis
//                   conforme o ritmo de alimentação, Woods et al. (2017)

const KG = 1 / 1.98847e30
export const M_TERRA = 5.972e24 * KG
export const M_LUA = 7.342e22 * KG
export const M_TONELADA = 1e3 * KG
/** Asteroide de uns 500 metros, como Bennu. */
export const M_INICIAL = 7.33e10 * KG
/** A partir daqui a gravidade vence a rocha e o corpo fica redondo. */
export const M_REDONDO = 5e20 * KG
/** A partir daqui o corpo segura hidrogênio e hélio. */
export const M_GAS = 2 * M_TERRA
export const M_GIGANTE = 0.002
export const M_DEUTERIO = 0.0124
export const M_HIDROGENIO = 0.075
export const M_INCHACO = 100
export const M_COLAPSO = 2e5

export const R_SOL_KM = 695700
const T_SOL = 5772
const G_SOL_EM_TERRAS = 27.94
const RS_POR_SOL_KM = 2.95325

// [massa em sóis, raio em raios solares, temperatura da superfície em K]
const TABELA: [number, number, number][] = [
  [M_INICIAL, 0.245 / R_SOL_KM, 100],
  [6.687e15 * KG, 8.42 / R_SOL_KM, 100],
  [1.7e18 * KG, 49 / R_SOL_KM, 100],
  [2.59e20 * KG, 262.7 / R_SOL_KM, 100],
  [M_LUA, 1737.4 / R_SOL_KM, 100],
  [6.417e23 * KG, 3389.5 / R_SOL_KM, 100],
  [M_TERRA, 6371 / R_SOL_KM, 100],
  [M_GAS, 7840 / R_SOL_KM, 100],
  [1.024e26 * KG, 24622 / R_SOL_KM, 100],
  [5.683e26 * KG, 58232 / R_SOL_KM, 105],
  [1.898e27 * KG, 69911 / R_SOL_KM, 124],
  [M_GIGANTE, 0.105, 129],
  [0.003, 0.105, 162],
  [0.005, 0.105, 220],
  [0.008, 0.103, 284],
  [0.01, 0.101, 322],
  [0.015, 0.098, 399],
  [0.02, 0.095, 473],
  [0.03, 0.09, 610],
  [0.04, 0.085, 760],
  [0.05, 0.082, 931],
  [0.06, 0.079, 1120],
  [0.07, 0.081, 1524],
  [0.072, 0.083, 1712],
  [0.075, 0.089, 2006],
  [0.08, 0.099, 2320],
  [0.09, 0.113, 2622],
  [0.1, 0.125, 2785],
  [0.123, 0.156, 2930],
  [0.162, 0.196, 3060],
  [0.23, 0.274, 3210],
  [0.37, 0.361, 3430],
  [0.44, 0.446, 3560],
  [0.5, 0.501, 3660],
  [0.57, 0.588, 3850],
  [0.7, 0.701, 4440],
  [0.78, 0.755, 4830],
  [0.88, 0.813, 5270],
  [0.94, 0.914, 5480],
  [1.0, 1.0, 5772],
  [1.06, 1.1, 5930],
  [1.18, 1.221, 6180],
  [1.33, 1.473, 6550],
  [1.61, 1.728, 7220],
  [1.88, 1.785, 8100],
  [2.18, 2.193, 9700],
  [2.75, 2.49, 10700],
  [3.92, 2.94, 14000],
  [5.4, 3.61, 17000],
  [7.3, 4.06, 20600],
  [11.8, 5.71, 26000],
  [17.7, 7.16, 31400],
  [23.6, 8.47, 35100],
  [35, 10.27, 39500],
  [48, 12.13, 42900],
  [59, 13.43, 44900],
  [100, 17, 48000],
  [300, 2600 * Math.sqrt(3), 5000],
  [M_COLAPSO, 2600 * Math.sqrt(M_COLAPSO / 100), 5000],
]

const LOGS = TABELA.map(([m, r, t]) => [Math.log10(m), Math.log10(r), Math.log10(t)])

export interface Corpo {
  massa: number
  raioKm: number
  temperaturaK: number
  luminosidadeSol: number
  gravidadeTerra: number
  /** g/cm³ */
  densidade: number
  /** km/s */
  escape: number
}

export function corpo(massa: number): Corpo {
  const lm = Math.log10(massa)
  let i = 1
  while (i < LOGS.length - 1 && LOGS[i][0] < lm) i++
  const [m0, r0, t0] = LOGS[i - 1]
  const [m1, r1, t1] = LOGS[i]
  const f = Math.min(1, Math.max(0, (lm - m0) / (m1 - m0)))
  const raio = 10 ** (r0 + (r1 - r0) * f)
  const temperaturaK = 10 ** (t0 + (t1 - t0) * f)
  return {
    massa,
    raioKm: raio * R_SOL_KM,
    temperaturaK,
    luminosidadeSol: raio ** 2 * (temperaturaK / T_SOL) ** 4,
    gravidadeTerra: (massa / raio ** 2) * G_SOL_EM_TERRAS,
    densidade: 1.41 * (massa / raio ** 3),
    escape: 617.7 * Math.sqrt(massa / raio),
  }
}

/** Buraco negro sem rotação (Schwarzschild). */
export function buracoNegro(massa: number) {
  const raioKm = RS_POR_SOL_KM * massa
  return {
    raioKm,
    sombraKm: raioKm * Math.sqrt(27) / 2,
    /** Pico de temperatura do disco, perto do limite de Eddington. */
    discoK: 6.3e5 * (massa / 1e8) ** -0.25,
  }
}

export interface Estagio {
  id: string
  ate: number
  nome: string
  frase: string
}

const ESTAGIOS: Estagio[] = [
  {
    id: 'asteroide', ate: M_REDONDO, nome: 'Asteroide',
    frase: 'Rocha e pó mal grudados. A gravidade é fraca demais para dar a ele uma forma redonda.',
  },
  {
    id: 'planeta-anao', ate: 1e23 * KG, nome: 'Planeta anão',
    frase: 'A gravidade venceu a resistência da rocha e puxou tudo para a forma mais compacta: uma esfera.',
  },
  {
    id: 'rochoso', ate: M_GAS, nome: 'Planeta rochoso',
    frase: 'O interior derrete e se separa, com ferro no centro e rocha em volta. Os maiores já seguram uma atmosfera.',
  },
  {
    id: 'envelope', ate: 50 * M_TERRA, nome: 'Planeta com manto de gás',
    frase: 'Agora ele segura até hidrogênio e hélio. O gás se acumula sobre a rocha, e o planeta incha rápido.',
  },
  {
    id: 'gigante-gasoso', ate: M_DEUTERIO, nome: 'Gigante gasoso',
    frase: 'Hidrogênio e hélio, sem fusão. A massa nova quase não aumenta o tamanho, só comprime o gás.',
  },
  {
    id: 'ana-marrom', ate: M_HIDROGENIO, nome: 'Anã marrom',
    frase: 'O núcleo chegou a fundir deutério, mas não esquenta o bastante para sustentar a fusão do hidrogênio.',
  },
  {
    id: 'ana-vermelha', ate: 0.6, nome: 'Anã vermelha',
    frase: 'O hidrogênio começou a virar hélio no núcleo. Agora o corpo brilha com luz própria.',
  },
  {
    id: 'ana-laranja', ate: 0.85, nome: 'Anã laranja',
    frase: 'Mais massa aperta e esquenta o núcleo. A fusão acelera e a cor vai do vermelho ao branco.',
  },
  {
    id: 'tipo-sol', ate: 1.15, nome: 'Estrela como o Sol',
    frase: 'A gravidade puxa para dentro, a energia da fusão empurra para fora. Vista do espaço, a luz é quase branca.',
  },
  {
    id: 'branca', ate: 2.6, nome: 'Estrela branca',
    frase: 'O dobro da massa do Sol já rende mais de dez vezes o brilho. O combustível também acaba mais cedo.',
  },
  {
    id: 'azul', ate: 16, nome: 'Estrela azul',
    frase: 'O núcleo passou a usar carbono, nitrogênio e oxigênio para fundir hidrogênio muito mais rápido.',
  },
  {
    id: 'azul-massiva', ate: M_INCHACO, nome: 'Estrela azul massiva',
    frase: 'A própria luz já empurra as camadas de fora. Uma estrela assim dura só alguns milhões de anos.',
  },
  {
    id: 'supergigante', ate: 1e4, nome: 'Protoestrela supergigante',
    frase: 'O gás chega mais rápido do que a estrela consegue se acomodar. Ela incha, e a superfície esfria.',
  },
  {
    id: 'supermassiva', ate: M_COLAPSO, nome: 'Estrela supermassiva',
    frase: 'Quase toda a sustentação vem da pressão da luz. Pela relatividade, esse equilíbrio tem um limite.',
  },
]

export const estagio = (massa: number): Estagio =>
  ESTAGIOS.find((e) => massa < e.ate) ?? ESTAGIOS[ESTAGIOS.length - 1]
