import { M_LUA, M_TERRA, M_TONELADA } from './fisica.ts'

/** Dois algarismos significativos; uma casa decimal abaixo de 10. */
export function numero(n: number): string {
  if (n < 9.95) return n.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })
  const p = 10 ** Math.max(0, Math.floor(Math.log10(n)) - 1)
  return (Math.round(n / p) * p).toLocaleString('pt-BR')
}

const ESCALAS: [number, string, string][] = [
  [1e18, 'quintilhão', 'quintilhões'],
  [1e15, 'quatrilhão', 'quatrilhões'],
  [1e12, 'trilhão', 'trilhões'],
  [1e9, 'bilhão', 'bilhões'],
  [1e6, 'milhão', 'milhões'],
]

/** Junta número, escala e unidade: "3,8 milhões de sóis". */
function comUnidade(n: number, singular: string, plural: string): string {
  for (const [v, um, varios] of ESCALAS) {
    if (n >= v * 0.995) return `${numero(n / v)} ${n / v < 1.95 ? um : varios} de ${plural}`
  }
  if (n >= 9950) return `${numero(n / 1e3)} mil ${plural}`
  return `${numero(n)} ${n < 1.95 ? singular : plural}`
}

/** Fração com duas casas abaixo de 1: "0,13 sol". */
const fracao = (n: number, singular: string, plural: string) =>
  n < 0.95
    ? `${n.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${singular}`
    : comUnidade(n, singular, plural)

export function formatarMassa(sois: number): string {
  if (sois < 0.01 * M_LUA) return comUnidade(sois / M_TONELADA, 'tonelada', 'toneladas')
  if (sois < 0.1 * M_TERRA) return fracao(sois / M_LUA, 'Lua', 'Luas')
  if (sois < 0.0745) return fracao(sois / M_TERRA, 'Terra', 'Terras')
  return fracao(sois, 'sol', 'sóis')
}

export const formatarKm = (km: number) =>
  km < 0.995 ? `${numero(km * 1e3)} m` : comUnidade(km, 'km', 'km')

const semUnidade = (n: number) => comUnidade(n, '', '').replace(/ de $/, '').trim()

export function formatarBrilho(sois: number): string {
  if (sois < 1e-7) return 'quase nenhum'
  if (sois < 0.095) return `1/${semUnidade(1 / sois)} do Sol`
  return comUnidade(sois, 'Sol', 'sóis')
}

export const formatarTemperatura = (k: number) => {
  const c = k - 273.15
  return c < 0 ? `−${numero(-c)} °C` : c >= 995e3 ? comUnidade(c, '°C', '°C') : c >= 9950 ? `${numero(c / 1e3)} mil °C` : `${numero(c)} °C`
}

export const formatarGravidade = (g: number) =>
  g < 0.095 ? `1/${semUnidade(1 / g)} da Terra` : `${semUnidade(g)} × a da Terra`

export const formatarVelocidade = (kms: number) =>
  kms < 0.995 ? `${numero(kms * 1e3)} m/s` : `${numero(kms)} km/s`

export const formatarDensidade = (d: number) => `${numero(d)} × a da água`

export function formatarTempo(s: number): string {
  const ano = 365.25 * 86400
  for (const [v, um, varios] of [[ano, 'ano', 'anos'], [86400, 'dia', 'dias'], [3600, 'hora', 'horas'], [60, 'minuto', 'minutos']] as const)
    if (s >= v * 0.995) return comUnidade(s / v, um, varios)
  if (s < 0.9995e-3) return comUnidade(s * 1e6, 'microssegundo', 'microssegundos')
  if (s < 0.9995) return comUnidade(s * 1e3, 'milissegundo', 'milissegundos')
  return comUnidade(s, 'segundo', 'segundos')
}

/** Velocidade com precisão para acompanhar uma órbita: "0,052 m/s", "7,7 km/s", "31% da luz". */
export function formatarRapidez(kms: number): string {
  const fracaoLuz = kms / 299792.458
  const dois = (n: number) => n.toLocaleString('pt-BR', { maximumSignificantDigits: n >= 100 ? 3 : 2 })
  if (fracaoLuz >= 0.99) return `${(fracaoLuz * 100).toLocaleString('pt-BR', { maximumFractionDigits: 1 })}% da luz`
  if (fracaoLuz >= 0.05) return `${dois(fracaoLuz * 100)}% da luz`
  return kms < 0.9995 ? `${dois(kms * 1e3)} m/s` : `${dois(kms)} km/s`
}
