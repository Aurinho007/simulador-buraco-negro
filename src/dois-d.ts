import '@fontsource-variable/archivo/wdth.css'
import './style.css'
import './dois-d.css'
import { contorno, desenharBuraco, desenharCorpo } from './corpo2d.ts'
import { css } from './cor.ts'
import { PASSOS, ligarRegua, massaEm, paraPasso, pulaColapso } from './escala.ts'
import { M_COLAPSO, corpo, estagio } from './fisica.ts'
import {
  V_MAX, avancar, escalaDeTempo, escapa, gmDe, lancarParaEsquerda, naRegua, noControle, outraPonta, periodo, prever, ritmoVisivel, rsDe,
  vCircular, vEscape, velocidade, type Pedra,
} from './orbita.ts'
import { FOLGA, Regua, corAparente } from './regua.ts'
import { formatarKm, formatarMassa, formatarRapidez, formatarTempo } from './texto.ts'

type Fase = 'corpo' | 'colapso' | 'buraco'
type Modo = 'soltar' | 'canhao'
type Ponto = { x: number; y: number }
interface Solta extends Pedra {
  cor: string; rastro: number[]; giro: number
  v0: number // velocidade de lançamento
  massa: number // a do corpo no lançamento: se mudar, os textos abaixo deixam de valer
  saida: string // o que dizer se a pedra for embora
  volta: string // o que dizer se ela sair da tela ainda presa ao corpo
  varrido?: number // só nos tiros de canhão: ângulo percorrido em volta do corpo
}

const el = <T extends HTMLElement>(id: string) => document.getElementById(id) as T
const limitar = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x))
const suave = (a: number, b: number, x: number) => {
  const t = limitar((x - a) / (b - a), 0, 1)
  return t * t * (3 - 2 * t)
}

const tela = el<HTMLCanvasElement>('ceu')
const c = tela.getContext('2d')!
const seletor = el<HTMLInputElement>('seletor')
const rapidez = el<HTMLInputElement>('velocidade')
const botaoPedra = el<HTMLButtonElement>('pedra')
const regua = new Regua(el<HTMLCanvasElement>('perfil'))

// ---------- corpo central ----------
let fase: Fase = 'corpo'
let alvo = 0
let atual = 0
let visto = 0
let segurando = 0
let tempoSegurando = 0
let tColapso = 0

const TOQUE = 0.004
// Colapso, em segundos: a estrela cai na escala antiga, depois a vista se aproxima.
const QUEDA = 2.4
const APROXIMA = 3.4
const FIM = 6.4

const RS_FINAL = rsDe(gmDe(M_COLAPSO))
const R_ESTRELA = corpo(M_COLAPSO).raioKm

let largura = 0, altura = 0, cx = 0, cy = 0, raioBase = 32
let raioVista = 32 // com o canhão a vista é mais próxima, para dar para ver as quedas
let teto = 56 // onde acaba o menu de cima

// De onde sai o tiro, a partir do centro: em raios do corpo e, no buraco negro, em raios do horizonte.
const ALTURA = 1.35
const ALTURA_BURACO = 5

/** Tudo o que depende do corpo neste instante. */
function situacao() {
  const massa = massaEm(atual)
  const gm = gmDe(massa)
  let raioKm = corpo(massa).raioKm
  let px = raioVista * (0.75 + 0.25 * atual)
  let kmPorPx = raioKm / px
  let canhaoKm = raioKm * ALTURA
  // Com o canhão, uma volta rente ao corpo leva 7 segundos.
  const ritmoEm = (corpoKm: number, bocaKm: number) => modo === 'canhao' ? periodo(bocaKm, gm) / 7 : escalaDeTempo(corpoKm, gm)
  let ritmo = ritmoEm(raioKm, canhaoKm)
  let encolhe = 1
  let pxVista = px // tamanho de referência do corpo na tela, mesmo durante o colapso
  if (fase !== 'corpo') {
    const f = fase === 'buraco' ? 1 : suave(APROXIMA, FIM, tColapso)
    const x = limitar(tColapso / QUEDA, 0, 1)
    encolhe = (1 - x * x) ** (2 / 3)
    raioKm = Math.max(RS_FINAL, R_ESTRELA * encolhe)
    const pxFim = raioBase * 0.72
    pxVista = raioVista + (pxFim - raioVista) * f
    canhaoKm = fase === 'buraco' ? RS_FINAL * ALTURA_BURACO : R_ESTRELA * ALTURA
    const mistura = (a: number, b: number) => Math.exp(Math.log(a) + (Math.log(b) - Math.log(a)) * f)
    kmPorPx = mistura(R_ESTRELA / raioVista, RS_FINAL / pxFim)
    ritmo = mistura(ritmoEm(R_ESTRELA, R_ESTRELA * ALTURA), ritmoEm(RS_FINAL, RS_FINAL * ALTURA_BURACO))
    px = raioKm / kmPorPx
  }
  const buraco = raioKm <= RS_FINAL * 1.0001 && fase !== 'corpo'
  const vRef = vCircular(modo === 'canhao' ? canhaoKm : 5 * pxVista * kmPorPx, gm)!
  return { massa, gm, raioKm, px, kmPorPx, ritmo, vRef, canhaoKm, encolhe, buraco, raioEm: (a: number) => raioKm * contorno(a, massa) }
}
type Situacao = ReturnType<typeof situacao>

function pedir(u: number) {
  if (fase === 'corpo') alvo = limitar(u, 0, 1)
  sincronizar()
}
function sincronizar() {
  seletor.value = String(paraPasso(alvo))
  seletor.disabled = fase !== 'corpo'
  el<HTMLButtonElement>('menos').disabled = fase !== 'corpo' || alvo <= 0
  el<HTMLButtonElement>('mais').disabled = fase !== 'corpo' || alvo >= 1
}
function mudarFase(f: Fase) {
  fase = f
  document.body.dataset.fase = f
  sincronizar()
}

// Na régua a massa muda na hora; a animação fica para os botões de mais e menos.
ligarRegua(seletor, (u, clique) => {
  if (fase !== 'corpo') return sincronizar()
  const de = atual
  alvo = atual = limitar(u, 0, 1)
  visto = Math.max(visto, atual)
  if (pulaColapso(de, atual, clique)) virarBuraco()
  else sincronizar()
})
for (const [id, sinal] of [['mais', 1], ['menos', -1]] as const) {
  const b = el<HTMLButtonElement>(id)
  b.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return
    b.setPointerCapture(e.pointerId)
    segurando = sinal
    tempoSegurando = 0
    pedir(alvo + sinal * TOQUE)
  })
  for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture'] as const)
    b.addEventListener(ev, () => (segurando = 0))
  b.addEventListener('click', (e) => { if (e.detail === 0) pedir(alvo + sinal * TOQUE) })
}
window.addEventListener('blur', () => (segurando = 0))

// ---------- pedras ----------
const CORES = ['#ffd49a', '#9fd3ff', '#ffb3ab', '#bfe8b0', '#d8c5ff']
const MAX_PEDRAS = 40
let pedras: Solta[] = []
let lancadas = 0
/** Caminhos dos tiros que caíram: ficam na tela para comparar um com o outro. */
let quedas: { rastro: number[]; cor: string; massa: number }[] = []
const MAX_QUEDAS = 12
let batidas: { x: number; y: number; t: number }[] = []
/** Pedras que saíram da tela: já não são calculadas, só o rastro termina de apagar. */
let fugas: { pedra: Solta; t: number }[] = []
/** Pedra na mão, em pixels da tela. */
let mao: Ponto | null = null
/** Último ponto usado, em pixels a partir do centro: é onde o controle de velocidade mostra o caminho. */
let ultimo = { x: 0, y: 0 }
/** Onde o mouse está sobre o espaço: é ali que um clique valeria. */
let passando: Ponto | null = null
let previaAte = 0
/** Alguma pedra ficou de fora quando a vista se aproximou do buraco negro. */
let ficouLonge = false

let ritmoAgora = 0

let modo: Modo = 'soltar'
/** Posição do controle de velocidade em cada modo. O canhão começa com um tiro fraco. */
const guardada: Record<Modo, string> = { soltar: '0', canhao: '160' }

const COMO_USAR: Record<Modo, string> = {
  soltar: 'Arraste a pedra para o espaço, ou clique onde quiser soltá-la.',
  canhao: 'Dispare e vá aumentando a velocidade: a pedra cai cada vez mais longe, até entrar em órbita.',
}
let aviso = COMO_USAR[modo]

const fugaEm = (rKm: number, s: Situacao) => Math.min(vEscape(rKm, s.gm), V_MAX)
const velocidadeEm = (rKm: number, s: Situacao) =>
  noControle(Number(rapidez.value) / PASSOS, s.vRef, fugaEm(rKm, s), ...(modo === 'canhao' ? [s.vRef] : []))

/** De onde e como a pedra sai quando o ponto escolhido na tela é `p`. Os tiros saem sempre do mesmo lugar. */
function partida(p: Ponto, s: Situacao) {
  const [x, y] = modo === 'canhao' ? [0, -s.canhaoKm] : [p.x * s.kmPorPx, p.y * s.kmPorPx]
  const r = Math.hypot(x, y), v = velocidadeEm(r, s)
  const ok = modo === 'canhao' ? fase !== 'colapso' : r > s.raioEm(Math.atan2(y, x)) * 1.03
  return { ok, r, x, y, v, pedra: () => lancarParaEsquerda(x, y, v, s.gm) }
}
type Partida = ReturnType<typeof partida>

function finaisDe({ x, r, v }: Partida, s: Situacao): Pick<Solta, 'saida' | 'volta' | 'varrido'> {
  if (modo === 'canhao') return {
    saida: `A pedra escapou: saiu a ${formatarRapidez(v)} e não volta mais.`,
    volta: `Está em órbita, mas a volta não cabe na tela: a pedra iria até ${formatarKm(outraPonta(r, v, s.gm) ?? 0)} do centro.`,
    varrido: 0,
  }
  // Lançada para a esquerda, só entra em órbita quem passa ao largo do corpo.
  const orbita = vCircular(r, s.gm)
  const passa = r - Math.abs(x) > s.raioKm * (s.buraco ? 4 : 1.3)
  return {
    saida: orbita && passa
      ? `A pedra escapou. Dali, com ${formatarRapidez(orbita)}, ela ficaria em órbita.`
      : 'A pedra escapou da gravidade do corpo.',
    volta: 'A pedra saiu da tela, mas não escapou: a gravidade ainda a traria de volta.',
  }
}

function soltar(p: Ponto) {
  const s = situacao()
  const de = partida(p, s)
  previaAte = 0
  if (!de.ok) {
    aviso = modo === 'canhao' ? 'Espere o colapso terminar.' : 'Solte a pedra fora do corpo.'
    return
  }
  ultimo = p
  pedras.push({
    ...de.pedra(), ...finaisDe(de, s),
    cor: CORES[lancadas++ % CORES.length], rastro: [de.x, de.y], giro: Math.random() * 6, v0: de.v, massa: s.massa,
  })
  if (pedras.length > MAX_PEDRAS) pedras.shift()
  aviso = modo === 'canhao'
    ? de.v > 0 ? `Pedra disparada a ${formatarRapidez(de.v)}.` : 'Sem velocidade, a pedra só cai.'
    : `Pedra solta a ${formatarKm(de.r)} do centro, ${de.v > 0 ? `com ${formatarRapidez(de.v)}` : 'parada'}.`
}

const noCentro = (e: PointerEvent) => ({ x: e.clientX - cx, y: e.clientY - cy })
const limiteInferior = () => el('leitura').getBoundingClientRect().top

tela.addEventListener('pointerdown', (e) => {
  if (e.button !== 0) return
  tela.setPointerCapture(e.pointerId)
  mao = noCentro(e)
})
tela.addEventListener('pointermove', (e) => {
  if (mao) mao = noCentro(e)
  passando = e.pointerType === 'mouse' ? noCentro(e) : null
})
tela.addEventListener('pointerleave', () => (passando = null))
tela.addEventListener('pointerup', () => {
  if (mao) soltar(mao)
  mao = null
})
tela.addEventListener('pointercancel', () => (mao = null))

let inicioArraste: [number, number] | null = null
let arrastou = false
botaoPedra.addEventListener('pointerdown', (e) => {
  if (e.button !== 0) return
  botaoPedra.setPointerCapture(e.pointerId)
  inicioArraste = [e.clientX, e.clientY]
  arrastou = false
})
botaoPedra.addEventListener('pointermove', (e) => {
  if (!inicioArraste || modo === 'canhao') return // o canhão só dispara com um toque
  if (Math.hypot(e.clientX - inicioArraste[0], e.clientY - inicioArraste[1]) > 6) arrastou = true
  if (arrastou) mao = noCentro(e)
})
botaoPedra.addEventListener('pointerup', (e) => {
  if (arrastou && mao && e.clientY < limiteInferior()) soltar(mao)
  mao = null
  inicioArraste = null
})
botaoPedra.addEventListener('pointercancel', () => (mao = inicioArraste = null))
botaoPedra.addEventListener('click', () => { if (!arrastou) soltar({ ...ultimo }); arrastou = false })

// ---------- velocidade ----------
const mostrarPrevia = () => (previaAte = performance.now() + 2500)
rapidez.addEventListener('input', mostrarPrevia)

for (const opcao of document.querySelectorAll<HTMLInputElement>('[name=modo]'))
  opcao.addEventListener('change', () => {
    guardada[modo] = rapidez.value
    modo = document.body.dataset.modo = opcao.value as Modo
    rapidez.value = guardada[modo]
    limpar()
    medir()
    mostrarPrevia()
  })

function escreverVelocidade() {
  const s = situacao()
  const { r, v } = [mao, passando].map((p) => p && partida(p, s)).find((de) => de?.ok) ?? partida(ultimo, s)
  const fuga = fugaEm(r, s), marca = naRegua(fuga, s.vRef), orbita = naRegua(s.vRef, s.vRef)
  const texto = v > 0 ? formatarRapidez(v) : 'Parada'
  escrever('velocidade-valor', texto)
  rapidez.setAttribute('aria-valuetext', texto)
  const trilho = rapidez.parentElement!
  trilho.style.setProperty('--t', String(Number(rapidez.value) / PASSOS))
  el('marca').style.setProperty('--em', String(marca))
  el('marca-orbita').style.setProperty('--em', String(orbita))
  escrever('escape', `Escape: ${formatarRapidez(fuga)}`)
  escrever('orbita', `Órbita: ${formatarRapidez(s.vRef)}`)
  escrever('pedra-nome', modo === 'canhao' ? 'Disparar' : 'Pegue a pedra')
  // Cada valor fica junto da sua marca; com o canhão, um de cada lado das duas.
  const rot = el('limites'), larg = trilho.clientWidth, w = rot.offsetWidth
  const [centro, eixo] = modo === 'canhao' ? [(marca + orbita) / 2, el('orbita').offsetWidth + 6] : [marca, w / 2]
  rot.style.transform = `translateX(${limitar(FOLGA + centro * (larg - 2 * FOLGA) - eixo, 0, larg - w)}px)`
}

// ---------- opções ----------
function limpar() {
  pedras = []
  quedas = []
  batidas = []
  fugas = []
  aviso = COMO_USAR[modo]
}
el('limpar').addEventListener('click', limpar)
el('recomecar').addEventListener('click', () => {
  alvo = atual = visto = tColapso = segurando = 0
  limpar()
  mudarFase('corpo')
  medir()
})
const modelo = el<HTMLDialogElement>('modelo')
el('abrir-modelo').addEventListener('click', () => modelo.showModal())
modelo.addEventListener('click', (e) => { if (e.target === modelo) modelo.close() })

// ---------- tela ----------
const ESTRELAS = Array.from({ length: 170 }, (_, i) => {
  const h = (k: number) => { const v = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return v - Math.floor(v) }
  return [h(1), h(2), 0.4 + 0.7 * h(3) ** 3, 0.18 + 0.5 * h(4) ** 2]
})

const pontoInicial = (): Ponto => ({ x: 0, y: -Math.min(raioBase * 5, cy - teto - 8) })

function medir() {
  largura = innerWidth
  altura = innerHeight
  const dpr = Math.min(devicePixelRatio || 1, 2)
  tela.width = Math.round(largura * dpr)
  tela.height = Math.round(altura * dpr)
  c.setTransform(dpr, 0, 0, dpr, 0, 0)
  // O corpo fica no meio do espaço livre acima do painel, e não sai de lá.
  cx = largura / 2
  teto = largura <= 620 ? el('opcoes').getBoundingClientRect().bottom : 56
  cy = Math.max(teto + 54, (teto + limiteInferior()) / 2)
  raioBase = limitar(Math.min(largura, altura) * 0.046, 26, 42)
  raioVista = modo === 'canhao' ? Math.min(raioBase * 2.6, (cy - teto - 34) / ALTURA) : raioBase
  ultimo = pontoInicial()
}
addEventListener('resize', medir)

function virarBuraco() {
  const haviaOrbitas = fase === 'colapso' && (ficouLonge || pedras.length > 0)
  tColapso = FIM // quem veio direto pela régua não passou pelo colapso
  mudarFase('buraco')
  aviso = modo === 'canhao'
    ? 'Agora a pedra sai a 5 raios do horizonte. Devagar, ela é engolida.'
    : haviaOrbitas
    ? 'A vista se aproximou, e as pedras antigas ficaram fora da tela. Solte outras.'
    : 'Solte uma pedra perto dele. Aqui a relatividade muda as órbitas.'
  pedras = []
}

function avancarTudo(dt: number) {
  if (segurando && fase === 'corpo') {
    tempoSegurando += dt
    if (tempoSegurando > 0.3) pedir(alvo + segurando * dt * limitar(0.012 + tempoSegurando * 0.012, 0, 0.06))
  }
  if (fase === 'corpo') {
    atual += limitar((alvo - atual) * (1 - Math.exp(-dt * 5)), -0.16 * dt, 0.08 * dt)
    if (Math.abs(alvo - atual) < 2e-4) atual = alvo
    visto = Math.max(visto, atual)
    if (atual >= 1) {
      tColapso = 0
      ficouLonge = false
      mudarFase('colapso')
      aviso = !pedras.length ? '' : modo === 'soltar'
        ? 'A estrela some, mas a massa é a mesma: as pedras continuam na mesma órbita.'
        : 'A estrela some, mas a massa é a mesma: a gravidade sobre as pedras não muda.'
    }
  } else if (fase === 'colapso') {
    tColapso += dt
    if (tColapso >= FIM) virarBuraco()
  }

  const s = situacao()
  const naTela = (p: Pedra) => Math.abs(p.x / s.kmPorPx) < largura / 2 + 20
    && p.y / s.kmPorPx > -cy - 20 && p.y / s.kmPorPx < altura - cy + 20
  // Uma pedra rápida demais para os olhos desacelera o tempo de tudo enquanto está na tela.
  ritmoAgora = Math.min(s.ritmo, ...pedras.map((p) => ritmoVisivel(p.v0, s.kmPorPx, s.ritmo)))
  const vivas: Solta[] = []
  for (const p of pedras) {
    const antes = velocidade(p, s.gm)
    const angulo = Math.atan2(p.y, p.x)
    const dentro = Math.hypot(p.x, p.y) <= s.raioEm(angulo)
    const destino = avancar(p, dt * ritmoAgora, s.gm, s.raioEm, s.buraco)
    if (p.varrido !== undefined) {
      const d = Math.atan2(p.y, p.x) - angulo, volta = 2 * Math.PI
      const agora = p.varrido + Math.abs(Math.atan2(Math.sin(d), Math.cos(d)))
      if (p.varrido < volta && agora >= volta) aviso = 'Em órbita: a pedra deu a volta inteira sem cair.'
      p.varrido = agora
    }
    if (destino !== 'livre' && p.varrido !== undefined) {
      quedas.push({ rastro: [...p.rastro, p.x, p.y], cor: p.cor, massa: s.massa })
      if (quedas.length > MAX_QUEDAS) quedas.shift()
    }
    if (destino === 'livre' && !naTela(p)) {
      // Fora da tela a pedra deixa de existir: nada mais é calculado nem desenhado.
      fugas.push({ pedra: p, t: 0 })
      if (fase === 'colapso') ficouLonge = true
      else if (escapa(p, s.gm)) aviso = p.massa === s.massa ? p.saida : 'A pedra escapou da gravidade do corpo.'
      else aviso = p.massa === s.massa ? p.volta : 'A pedra saiu da tela.'
    } else if (destino === 'livre') {
      const n = p.rastro.length
      if (Math.hypot(p.x - p.rastro[n - 2], p.y - p.rastro[n - 1]) > 2.5 * s.kmPorPx) {
        p.rastro.push(p.x, p.y)
        if (n > 1200) p.rastro.splice(0, 2)
      }
      vivas.push(p)
    } else if (destino === 'engolida') {
      aviso = p.varrido === undefined ? 'A pedra chegou ao horizonte. Nada volta dali.'
        : 'O buraco negro engoliu a pedra. Com mais velocidade, ela entra em órbita.'
    } else {
      batidas.push({ x: p.x, y: p.y, t: 0 })
      const longe = (p.varrido ?? 0) * s.raioKm
      aviso = dentro ? 'O corpo cresceu até encostar na pedra.'
        : p.varrido === undefined ? `A pedra bateu a ${formatarRapidez(Math.max(antes, velocidade(p, s.gm)))}.`
        : p.varrido < 0.02 ? 'A pedra caiu reto.'
        : `A pedra caiu a ${formatarKm(longe)} do ponto de partida. Com mais velocidade, ela vai mais longe.`
    }
  }
  pedras = vivas
  quedas = quedas.filter((q) => q.massa === s.massa) // com outra massa, os caminhos seriam outros
  for (const b of batidas) b.t += dt
  batidas = batidas.filter((b) => b.t < 0.9)
  for (const f of fugas) f.t += dt
  fugas = fugas.filter((f) => f.t < 1.6)
}

// ---------- desenho ----------
const FORMA_PEDRA = [[-9, -2], [-5, -8], [1, -9], [7, -6], [9, 0], [6, 7], [0, 9], [-7, 6]]
function desenharPedra(x: number, y: number, giro: number, tam: number, cor: string) {
  c.save()
  c.translate(x, y)
  c.rotate(giro)
  c.beginPath()
  for (const [a, b] of FORMA_PEDRA) c.lineTo((a * tam) / 9, (b * tam) / 9)
  c.closePath()
  c.fillStyle = cor
  c.fill()
  c.restore()
}

function rotulo(texto: string, x: number, y: number, preferirEsquerda = false) {
  c.font = "550 14px 'Archivo Variable', system-ui, sans-serif"
  const w = c.measureText(texto).width
  const direita = x + 16 + w < largura / 2 - 8 && !(preferirEsquerda && x - 16 - w > 8 - largura / 2)
  c.textAlign = direita ? 'left' : 'right'
  c.lineWidth = 4
  c.lineJoin = 'round'
  c.strokeStyle = 'rgb(0 0 0 / 0.75)'
  c.fillStyle = '#f1f0ee'
  const tx = x + (direita ? 16 : -16)
  c.strokeText(texto, tx, y - 10)
  c.fillText(texto, tx, y - 10)
}

function desenharRastro(p: Solta, k: number, forte: boolean, alfa = 1) {
  const n = p.rastro.length / 2, partes = 14
  c.strokeStyle = p.cor
  c.lineWidth = forte ? 2 : 1.5
  c.lineCap = 'butt'
  for (let j = 0; j < partes; j++) {
    const a = Math.floor((j * (n - 1)) / partes), b = Math.floor(((j + 1) * (n - 1)) / partes)
    if (b <= a && j < partes - 1) continue
    c.globalAlpha = alfa * (forte ? 0.85 : 0.45) * ((j + 1) / partes) ** 1.6
    c.beginPath()
    for (let i = a; i <= b; i++) c.lineTo(p.rastro[2 * i] / k, p.rastro[2 * i + 1] / k)
    if (j === partes - 1) c.lineTo(p.x / k, p.y / k)
    c.stroke()
  }
  c.globalAlpha = 1
}

function desenharMao(p: Ponto, s: Situacao, fantasma: boolean) {
  const de = partida(p, s), { ok, r, v } = de
  if (modo === 'canhao') {
    if (!ok) return
    p = { x: 0, y: de.y / s.kmPorPx }
  }
  if (ok) {
    const q = de.pedra()
    const caminho = prever(q, s.gm, s.raioEm, s.buraco, ritmoVisivel(v, s.kmPorPx, s.ritmo) * 16, 420)
    c.strokeStyle = 'rgb(255 255 255 / 0.55)'
    c.lineWidth = 1.5
    c.setLineDash([2, 6])
    c.beginPath()
    for (let i = 0; i < caminho.length; i += 2) {
      const px = caminho[i] / s.kmPorPx, py = caminho[i + 1] / s.kmPorPx
      c.lineTo(px, py)
      if (Math.hypot(px, py) > largura + altura) break // longe da tela, pontilhar só gasta tempo
      // Um tiro que dá a volta mostra uma volta só: o resto passaria por cima dela.
      if (modo === 'canhao' && i > 40 && px > 0 !== caminho[i - 2] > 0 && py < 0) break
    }
    c.stroke()
    c.setLineDash([])
    if (v > 0) {
      const d = Math.atan2(q.uy, q.ux), a = 34
      c.save()
      c.translate(p.x, p.y)
      c.rotate(d)
      c.strokeStyle = c.fillStyle = '#fff'
      c.lineWidth = 2
      c.beginPath()
      c.moveTo(10, 0)
      c.lineTo(a, 0)
      c.stroke()
      c.beginPath()
      c.moveTo(a + 7, 0)
      c.lineTo(a - 3, -5)
      c.lineTo(a - 3, 5)
      c.fill()
      c.restore()
    }
    const destino = modo === 'soltar' ? `a ${formatarKm(r)} do centro`
      : v >= vEscape(r, s.gm) ? 'escapa' : caminho.length < 2 * 421 ? 'cai' : 'entra em órbita'
    rotulo(`${v > 0 ? formatarRapidez(v) : 'Parada'}, ${destino}`, p.x, p.y - 8)
  }
  c.globalAlpha = fantasma ? 0.6 : 1
  desenharPedra(p.x, p.y, 0.3, 9, ok ? '#cfc8bf' : '#8a5a50')
  c.globalAlpha = 1
}

function desenhar(agora: number) {
  const s = situacao()
  c.fillStyle = '#000'
  c.fillRect(0, 0, largura, altura)
  c.fillStyle = '#fff'
  for (const [x, y, r, a] of ESTRELAS) {
    c.globalAlpha = a
    c.beginPath()
    c.arc(x * largura, y * altura, r, 0, 2 * Math.PI)
    c.fill()
  }
  c.globalAlpha = 1

  c.save()
  c.translate(cx, cy)
  const recente = pedras.at(-1)
  for (const q of quedas) {
    c.strokeStyle = q.cor
    c.globalAlpha = 0.5
    c.lineWidth = 1.5
    c.beginPath()
    for (let i = 0; i < q.rastro.length; i += 2) c.lineTo(q.rastro[i] / s.kmPorPx, q.rastro[i + 1] / s.kmPorPx)
    c.stroke()
  }
  c.globalAlpha = 1
  for (const f of fugas) desenharRastro(f.pedra, s.kmPorPx, true, 1 - f.t / 1.6)
  for (const p of pedras) desenharRastro(p, s.kmPorPx, p === recente)

  if (s.buraco) {
    if (s.px > 0.4) desenharBuraco(c, s.px, fase === 'buraco' ? 1 : suave(FIM - 0.8, FIM, tColapso))
  } else {
    const T = fase === 'colapso' ? Math.min(60000, 5000 * s.encolhe ** -0.55) : undefined
    desenharCorpo(c, s.massa, s.px, T)
  }

  for (const b of batidas) {
    c.globalAlpha = 1 - b.t / 0.9
    c.strokeStyle = '#ffe2bd'
    c.lineWidth = 2
    c.beginPath()
    c.arc(b.x / s.kmPorPx, b.y / s.kmPorPx, 4 + b.t * 26, 0, 2 * Math.PI)
    c.stroke()
  }
  c.globalAlpha = 1

  for (const p of pedras) {
    const x = p.x / s.kmPorPx, y = p.y / s.kmPorPx
    // Perto do horizonte a luz da pedra chega fraca e avermelhada.
    const f = s.buraco ? Math.sqrt(Math.max(0, 1 - s.raioKm / Math.hypot(p.x, p.y))) : 1
    c.globalAlpha = limitar(f * 2.2, 0.05, 1)
    desenharPedra(x, y, p.giro + agora * 0.0006, p === recente ? 7 : 5.5, f < 0.5 ? '#ff5a3c' : p.cor)
    c.globalAlpha = 1
    if (p === recente && !mao && Math.abs(x) < largura / 2 && y > -cy) rotulo(formatarRapidez(velocidade(p, s.gm)), x, y, modo === 'canhao' && x < 0) // com o canhão, fora do corpo
  }

  if (mao) desenharMao(mao, s, false)
  else if (agora < previaAte) desenharMao(ultimo, s, true)
  // Só a pedra à espera mostra de onde sai o próximo tiro.
  else if (modo === 'canhao' && fase !== 'colapso') desenharPedra(0, -s.canhaoKm / s.kmPorPx, 0.3, 7, '#8f8a83')
  c.restore()
}

// ---------- textos ----------
const cache = new Map<string, string>()
function escrever(id: string, texto: string) {
  if (cache.get(id) === texto) return
  cache.set(id, texto)
  el(id).textContent = texto
}

function atualizarTextos() {
  const s = situacao()
  escrever('nome', fase === 'corpo' ? estagio(s.massa).nome : fase === 'colapso' ? 'Colapso' : 'Buraco negro')
  escrever('escala', fase === 'colapso' ? 'A estrela cai sobre si mesma.'
    : `${formatarKm(s.raioKm * 2)} de diâmetro. Cada segundo aqui são ${formatarTempo(ritmoAgora || s.ritmo)} lá.`)
  escrever('aviso', aviso)
  escrever('massa', formatarMassa(s.massa))
  seletor.setAttribute('aria-valuetext', formatarMassa(massaEm(alvo)))
  el<HTMLButtonElement>('limpar').disabled = !pedras.length && !quedas.length
  escreverVelocidade()

  const rot = el('massa'), larg = el('regua').clientWidth, meio = rot.offsetWidth / 2
  rot.style.transform = `translateX(${limitar(FOLGA + atual * (larg - 2 * FOLGA) - meio, 0, larg - 2 * meio)}px)`
  const raiz = document.documentElement.style
  raiz.setProperty('--luz', fase === 'corpo' ? css(corAparente(s.massa)) : '#dfe6ff')
  raiz.setProperty('--peso', String(Math.round(fase === 'corpo' ? 250 + 550 * atual : 800)))
  raiz.setProperty('--largura', `${Math.round(fase === 'corpo' ? 100 + 25 * atual : 62)}%`)
}

// ---------- partida ----------
sincronizar()
medir()
atualizarTextos()
medir()
document.fonts.ready.then(medir)

let antes = performance.now()
function quadro(agora: number) {
  avancarTudo(Math.min((agora - antes) / 1000, 0.05))
  antes = agora
  desenhar(agora)
  atualizarTextos()
  regua.desenhar(atual, visto, fase === 'buraco')
  requestAnimationFrame(quadro)
}
requestAnimationFrame(quadro)

// Só em desenvolvimento: avança o tempo da simulação, para testar com a aba parada.
if (import.meta.env.DEV)
  Object.assign(window, {
    pular(segundos: number) {
      for (let t = 0; t < segundos; t += 1 / 60) avancarTudo(1 / 60)
      desenhar(performance.now())
      atualizarTextos()
      return `${fase} ${formatarMassa(massaEm(atual))}, ${pedras.length} pedras. ${aviso}`
    },
  })
