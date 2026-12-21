import '@fontsource-variable/archivo/wdth.css'
import './style.css'
import { Cena, FOCO } from './cena.ts'
import { css } from './cor.ts'
import { ligarRegua, massaEm, paraPasso, pulaColapso } from './escala.ts'
import { M_COLAPSO, M_GIGANTE, M_HIDROGENIO, M_TERRA, R_SOL_KM, buracoNegro, corpo, estagio } from './fisica.ts'
import { FOLGA, Regua, corAparente } from './regua.ts'
import {
  formatarBrilho, formatarDensidade, formatarGravidade, formatarKm, formatarMassa, formatarTemperatura, formatarVelocidade,
} from './texto.ts'

type Fase = 'inicio' | 'corpo' | 'colapso' | 'buraco'

const el = <T extends HTMLElement>(id: string) => document.getElementById(id) as T
const limitar = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x))
const suave = (a: number, b: number, x: number) => {
  const t = limitar((x - a) / (b - a), 0, 1)
  return t * t * (3 - 2 * t)
}

const tela = el<HTMLCanvasElement>('ceu')
const seletor = el<HTMLInputElement>('seletor')
const regua = new Regua(el<HTMLCanvasElement>('perfil'))
const poucoMovimento = matchMedia('(prefers-reduced-motion: reduce)')

// ---------- estado ----------
let fase: Fase = 'inicio'
// Posições no seletor, de 0 (asteroide) a 1 (buraco negro).
let alvo = 0 // pedida
let atual = 0 // mostrada
let visto = 0 // maior já alcançada
let nascimento = 0 // 0 → 1 enquanto o corpo aparece
let tColapso = 0
let acendeu = 0
let segurando = 0 // −1, 0 ou +1
let tempoSegurando = 0
let guinada = 0.5
let inclinacao = 0.17
let zoom = 1
let tempo = 0
let giro = 0
let disco = 0

// Duração das partes do colapso, em segundos.
const QUEDA = 3.2
const ESCURO = 4.0
const FIM = 9.2

function mudarFase(f: Fase) {
  fase = f
  document.body.dataset.fase = f
}

function pedir(u: number) {
  if (fase === 'corpo') alvo = limitar(u, 0, 1)
  sincronizar()
}

function virarBuraco() {
  mudarFase('buraco')
  sincronizar()
  // Os controles de massa acabaram aqui; o próximo passo possível é recomeçar.
  if (document.activeElement === document.body) el('recomecar').focus({ preventScroll: true })
}

function sincronizar() {
  seletor.value = String(paraPasso(alvo))
  seletor.disabled = fase !== 'corpo'
  el<HTMLButtonElement>('menos').disabled = fase !== 'corpo' || alvo <= 0
  el<HTMLButtonElement>('mais').disabled = fase !== 'corpo' || alvo >= 1
}

// ---------- controles ----------
const TOQUE = 0.004

el('comecar').addEventListener('click', () => {
  mudarFase('corpo')
  nascimento = poucoMovimento.matches ? 1 : 0
  sincronizar()
  seletor.focus({ preventScroll: true })
})

// Na régua a massa muda na hora; a animação fica para os botões de mais e menos.
ligarRegua(seletor, (u, clique) => {
  if (fase !== 'corpo') return sincronizar()
  const de = atual
  alvo = atual = limitar(u, 0, 1)
  visto = Math.max(visto, atual)
  nascimento = 1
  if (pulaColapso(de, atual, clique)) {
    disco = 1
    virarBuraco()
  } else sincronizar()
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
  // Teclado e leitores de tela disparam click sem ponteiro.
  b.addEventListener('click', (e) => { if (e.detail === 0) pedir(alvo + sinal * TOQUE) })
}
window.addEventListener('blur', () => (segurando = 0))

el('recomecar').addEventListener('click', () => {
  document.body.classList.add('trocando')
  setTimeout(() => {
    alvo = atual = visto = 0
    solta = null
    tColapso = acendeu = disco = segurando = 0
    zoom = 1
    nascimento = poucoMovimento.matches ? 1 : 0
    mudarFase('corpo')
    sincronizar()
    document.body.classList.remove('trocando')
  }, 450)
})

const modelo = el<HTMLDialogElement>('modelo')
el('abrir-modelo').addEventListener('click', () => modelo.showModal())
modelo.addEventListener('click', (e) => { if (e.target === modelo) modelo.close() })

const dedos = new Map<number, [number, number]>()
const abertura = () => {
  const [a, b] = [...dedos.values()]
  return Math.hypot(a[0] - b[0], a[1] - b[1])
}
tela.addEventListener('pointerdown', (e) => {
  tela.setPointerCapture(e.pointerId)
  dedos.set(e.pointerId, [e.clientX, e.clientY])
})
tela.addEventListener('pointermove', (e) => {
  const antes = dedos.get(e.pointerId)
  if (!antes) return
  if (dedos.size === 2) {
    const d = abertura()
    dedos.set(e.pointerId, [e.clientX, e.clientY])
    zoom = limitar((zoom * abertura()) / Math.max(d, 1), 0.5, 2.5)
    return
  }
  guinada -= (e.clientX - antes[0]) * 0.005
  inclinacao = limitar(inclinacao + (e.clientY - antes[1]) * 0.005, -1.45, 1.45)
  dedos.set(e.pointerId, [e.clientX, e.clientY])
})
for (const ev of ['pointerup', 'pointercancel'] as const)
  tela.addEventListener(ev, (e) => dedos.delete(e.pointerId))
tela.addEventListener('wheel', (e) => {
  e.preventDefault()
  zoom = limitar(zoom * Math.exp(-e.deltaY * 0.0012), 0.5, 2.5)
}, { passive: false })

// ---------- referências de tamanho ----------
/** Onde a pessoa largou a comparação, em fração da tela; null = ao lado do corpo. */
let solta: { x: number; y: number } | null = null

const REFERENCIAS = [
  { nome: 'Campo de futebol', km: 0.0525, tipo: 'lado', cor: '#5d8a4e' },
  { nome: 'Altura do Everest', km: 4.42, tipo: 'lado', cor: '#8d9197' },
  { nome: 'Cidade de São Paulo', km: 22, tipo: 'lado', cor: '#9a8f86' },
  { nome: 'Lua', km: 1737, tipo: 'lado', cor: '#b5b1aa' },
  { nome: 'Terra', km: 6371, tipo: 'lado', cor: '#4f7fae' },
  { nome: 'Júpiter', km: 69911, tipo: 'lado', cor: '#b99b78' },
  { nome: 'Sol', km: R_SOL_KM, tipo: 'lado', cor: '#fff3e2' },
  { nome: 'Órbita da Terra', km: 1.496e8, tipo: 'orbita', cor: '' },
  { nome: 'Órbita de Netuno', km: 4.5e9, tipo: 'orbita', cor: '' },
].map((dados) => {
  const no = document.createElement('button')
  no.type = 'button'
  no.className = `ref ${dados.tipo}`
  no.disabled = true
  no.setAttribute('aria-label', `Comparação de tamanho: ${dados.nome}. Arraste ou use as setas para mover.`)
  if (dados.cor) no.style.background = dados.cor
  const rotulo = Object.assign(document.createElement('span'), { textContent: dados.nome })
  no.append(rotulo)
  el('referencias').append(no)
  const r = { ...dados, no, rotulo, x: 0, y: 0 }

  const mover = (x: number, y: number) =>
    (solta = { x: limitar(x / innerWidth, 0.02, 0.98), y: limitar(y / innerHeight, 0.02, 0.98) })
  let pega: [number, number] | null = null
  no.addEventListener('pointerdown', (e) => {
    no.setPointerCapture(e.pointerId)
    pega = [e.clientX - r.x, e.clientY - r.y]
  })
  no.addEventListener('pointermove', (e) => { if (pega) mover(e.clientX - pega[0], e.clientY - pega[1]) })
  for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture'] as const)
    no.addEventListener(ev, () => (pega = null))
  no.addEventListener('keydown', (e) => {
    const d = ({ ArrowLeft: [-16, 0], ArrowRight: [16, 0], ArrowUp: [0, -16], ArrowDown: [0, 16] } as Record<string, number[]>)[e.key]
    if (!d) return
    e.preventDefault()
    mover(r.x + d[0], r.y + d[1])
  })
  return r
})

function posicionarReferencias(cx: number, cy: number, kmPorPx: number, corpoKm: number) {
  const corpoPx = corpoKm / kmPorPx
  const visivel = fase !== 'inicio' && nascimento > 0.95
  const lado = REFERENCIAS.filter((r) => r.tipo === 'lado' && r.km <= corpoKm * 0.5).pop()
  const maior = Math.hypot(innerWidth, innerHeight)
  for (const r of REFERENCIAS) {
    const px = r.km / kmPorPx
    let x = cx, y = cy, mostra: boolean
    if (r.tipo === 'orbita') {
      mostra = px > 12 && (fase === 'colapso' ? px < maior : px < corpoPx * 0.92)
    } else {
      mostra = r === lado && px >= 1.5 && fase !== 'colapso'
      if (fase === 'buraco') {
        x = Math.min(cx + corpoPx * 3.2, innerWidth - px - 52)
        y = Math.max(cy - corpoPx * 2.2, 76 + px)
      } else x += corpoPx * (corpoKm < 300 ? 1.25 : 1) + 34 + px
    }
    mostra &&= visivel
    r.no.disabled = !mostra
    r.no.style.opacity = mostra ? '1' : '0'
    if (!mostra) continue
    // No mergulho do colapso, as órbitas voltam ao centro para mostrar a escala.
    if (solta && fase !== 'colapso') {
      x = solta.x * innerWidth
      y = solta.y * innerHeight
    }
    r.x = x
    r.y = y
    const d = Math.max(2, px * 2)
    r.no.classList.toggle('sobre-luz', r.tipo === 'orbita' && Math.hypot(x - cx, y - cy) + px < corpoPx)
    r.no.classList.toggle('embaixo', r.tipo === 'lado' && x + px + 18 + r.rotulo.offsetWidth > innerWidth)
    r.no.classList.toggle('vazada', r.tipo === 'orbita' && px > 40)
    r.no.style.width = r.no.style.height = `${d}px`
    r.no.style.transform = `translate(${x - d / 2}px, ${y - d / 2}px)`
  }
}

// ---------- textos ----------
const cache = new Map<string, string>()
function escrever(id: string, texto: string) {
  if (cache.get(id) === texto) return
  cache.set(id, texto)
  el(id).textContent = texto
}

const celulas = Array.from({ length: 4 }, () => {
  const grupo = document.createElement('div')
  const dt = document.createElement('dt'), dd = document.createElement('dd')
  grupo.append(dt, dd)
  el('medidas').append(grupo)
  return { dt, dd }
})

function atualizarTextos() {
  const massa = massaEm(atual)
  let linhas: [string, string][]
  if (fase === 'colapso') {
    escrever('nome', 'Colapso')
    escrever('frase', 'A gravidade venceu a pressão da luz. O núcleo despenca sobre si mesmo e a estrela inteira cai atrás.')
    linhas = []
  } else if (fase === 'buraco') {
    const b = buracoNegro(massa)
    escrever('nome', 'Buraco negro')
    escrever('frase', 'Nem a luz sai do centro escuro. A parte de trás do disco aparece por cima porque a luz faz a curva.')
    linhas = [
      ['Horizonte', formatarKm(b.raioKm * 2)],
      ['Sombra', formatarKm(b.sombraKm * 2)],
      ['Gás do disco', formatarTemperatura(b.discoK)],
      ['1 h na borda do disco', '1 h 25 min aqui'],
    ]
  } else {
    const e = corpo(massa)
    const s = estagio(massa)
    escrever('nome', s.nome)
    escrever('frase', s.frase)
    // Temperatura e brilho próprios só dizem algo a partir dos gigantes gasosos.
    const meio: [string, string][] = massa < M_GIGANTE
      ? [['Densidade', formatarDensidade(e.densidade)], ['Para escapar dele', formatarVelocidade(e.escape)]]
      : [['Superfície', formatarTemperatura(e.temperaturaK)], ['Brilho', formatarBrilho(e.luminosidadeSol)]]
    linhas = [
      ['Diâmetro', formatarKm(e.raioKm * 2)],
      ...meio,
      ['Gravidade', formatarGravidade(e.gravidadeTerra)],
    ]
  }
  linhas.forEach(([a, b], i) => {
    if (celulas[i].dt.textContent !== a) celulas[i].dt.textContent = a
    if (celulas[i].dd.textContent !== b) celulas[i].dd.textContent = b
  })

  const texto = formatarMassa(massa)
  escrever('massa', texto)
  seletor.setAttribute('aria-valuetext', formatarMassa(massaEm(alvo)))
  const rotulo = el('massa')
  const larg = el('regua').clientWidth
  const x = FOLGA + atual * (larg - 2 * FOLGA)
  const meio = rotulo.offsetWidth / 2
  rotulo.style.transform = `translateX(${limitar(x - meio, 0, larg - 2 * meio)}px)`

  const raiz = document.documentElement.style
  raiz.setProperty('--luz', fase === 'corpo' ? css(corAparente(massa)) : '#dfe6ff')
  raiz.setProperty('--peso', String(Math.round(fase === 'corpo' ? 250 + 550 * atual : 800)))
  raiz.setProperty('--largura', `${Math.round(fase === 'corpo' ? 100 + 25 * atual : fase === 'colapso' ? 125 - 63 * suave(0, QUEDA, tColapso) : 62)}%`)
}

// ---------- câmera ----------
const camera = new Float32Array(9)
function orientar() {
  const ca = Math.cos(guinada), sa = Math.sin(guinada)
  const cb = Math.cos(inclinacao), sb = Math.sin(inclinacao)
  const f = [-cb * sa, -sb, -cb * ca]
  const d = [ca, 0, -sa]
  const c = [d[1] * f[2] - d[2] * f[1], d[2] * f[0] - d[0] * f[2], d[0] * f[1] - d[1] * f[0]]
  camera.set([...d, ...c, ...f])
}

const raioNaTela = (km: number) => 0.2 + (0.41 * (Math.log10(km) + 0.61)) / 11.52

// ---------- quadro ----------
function avancar(dt: number) {
  const calmo = poucoMovimento.matches
  tempo += dt * (calmo ? 0.15 : 1)
  if (!dedos.size) guinada += dt * (calmo ? 0 : 0.012)
  if (fase === 'inicio') return
  nascimento = Math.min(1, nascimento + dt / 1.2)

  if (segurando && fase !== 'colapso') {
    tempoSegurando += dt
    if (tempoSegurando > 0.3) pedir(alvo + segurando * dt * limitar(0.012 + tempoSegurando * 0.012, 0, 0.06))
  }

  // A massa mostrada persegue a pedida com velocidade limitada, para nenhum estágio passar batido.
  const antes = atual
  if (fase !== 'colapso') {
    const passo = (alvo - atual) * (1 - Math.exp(-dt * 5))
    atual += limitar(passo, -0.16 * dt, 0.08 * dt)
    if (Math.abs(alvo - atual) < 2e-4) atual = alvo
    visto = Math.max(visto, atual)
  }
  if (massaEm(antes) < M_HIDROGENIO && massaEm(atual) >= M_HIDROGENIO) acendeu = 1
  acendeu *= Math.exp(-dt * 1.1)
  giro += dt * (calmo ? 0.01 : 0.11 - 0.09 * suave(0, 5, Math.log10(massaEm(atual))))

  // Só no fim da escala: atual chega a 1 apenas quando a pessoa pede o último ponto.
  if (fase === 'corpo' && atual >= 1) {
    mudarFase('colapso')
    sincronizar()
    tColapso = calmo ? FIM - 0.05 : 0
  }
  if (fase === 'colapso') {
    tColapso += dt
    disco = suave(ESCURO + 0.8, FIM - 1, tColapso)
    if (tColapso >= FIM) virarBuraco()
  }
  if (fase === 'buraco') disco += (1 - disco) * (1 - Math.exp(-dt * 1.5))
}

function desenhar(cena: Cena) {
  const w = innerWidth, h = innerHeight
  const retrato = w < h
  const centro: [number, number] = [w / 2, h * (retrato ? 0.34 : 0.39)]
  const meia = Math.min(w, h * (retrato ? 0.6 : 1)) / 2
  orientar()

  const massa = massaEm(atual)
  const valores: Record<string, number> = {}
  let kmPorP: number, corpoKm: number
  let buraco = false

  const distFinal = Math.max(16 * Math.max(1, (1.3 * meia) / (w / 2)) / zoom, 10.5)

  if (fase === 'buraco' || (fase === 'colapso' && tColapso > ESCURO)) {
    const b = buracoNegro(massa)
    const inicio = (corpo(M_COLAPSO).raioKm / raioNaTela(corpo(M_COLAPSO).raioKm) / b.raioKm) * FOCO / zoom
    const f = fase === 'buraco' ? 1 : suave(ESCURO, FIM - 0.6, tColapso)
    const dist = Math.exp(Math.log(inicio) + (Math.log(distFinal) - Math.log(inicio)) * f)
    buraco = true
    kmPorP = (b.raioKm * dist) / FOCO
    corpoKm = b.sombraKm
    Object.assign(valores, { uDist: dist, uDisco: disco, uDiscoT: b.discoK })
  } else {
    const e = corpo(massa)
    const lm = Math.log10(massa)
    const lt = Math.log10(massa / M_TERRA)
    corpoKm = e.raioKm
    let raio = raioNaTela(e.raioKm) * zoom
    kmPorP = e.raioKm / raio
    let T = e.temperaturaK
    let apaga = 1
    if (fase === 'colapso') {
      // Queda livre a partir do repouso; o gás comprimido esquenta e, perto do
      // horizonte, a luz perde energia até sumir.
      const x = limitar(tColapso / QUEDA, 0, 1)
      const encolhe = Math.max(0.006, (1 - x * x) ** (2 / 3))
      raio *= encolhe
      corpoKm *= encolhe
      T = Math.min(60000, T * encolhe ** -0.55)
      const some = suave(QUEDA - 0.1, ESCURO - 0.1, tColapso)
      T *= 1 - 0.93 * some
      apaga = 1 - some
    }
    const nasce = fase === 'inicio' ? 0 : 1 - (1 - nascimento) ** 3
    const luz = suave(1100, 2700, T)
    Object.assign(valores, {
      uRaio: Math.max(raio * nasce, 1e-4),
      uGiro: giro,
      uT: T,
      uEmite: (0.12 * suave(700, 1300, T) + (1.15 + 0.35 * suave(6000, 30000, T)) * luz + acendeu * 1.2) * apaga,
      uReflete: (1 - suave(900, 2300, T)) * (1 - 0.55 * suave(250, 900, T)),
      // Superfície com convecção abaixo de ~7.500 K; lisa nas estrelas quentes.
      uGranulo: 0.24 - 0.21 * suave(6500, 11000, T),
      uGranuloEscala: 13 - 9.8 * suave(2, 4.5, lm),
      uManchas: 0.28 * suave(2300, 2900, T) * (1 - suave(5500, 7000, T)) * (1 - suave(0.3, 1, lm)),
      uHalo: (luz * (0.55 + 0.45 * suave(4000, 25000, T)) + acendeu * 0.8) * apaga * nasce,
      // Do monte de rocha irregular à esfera, e da rocha nua ao planeta coberto de nuvens.
      uForma: 1 - suave(-6, -3.9, lt),
      uCrateras: (1 - 0.4 * suave(-5, -2, lt)) * (1 - 0.88 * suave(-1.6, -0.1, lt)),
      uTom: suave(-2.2, -0.6, lt),
      uGasoso: 0.42 * suave(-0.8, 0.1, lt) + 0.58 * suave(0.15, 0.75, lt),
      uAtmos: suave(-1.1, 0, lt) * (1 - suave(1.9, 2.6, lt)),
    })
  }

  cena.desenhar({ centro, meia, tempo, camera, buraco, valores })
  posicionarReferencias(centro[0], centro[1], kmPorP / meia, corpoKm)
  if (fase !== 'inicio') {
    atualizarTextos()
    regua.desenhar(atual, visto, fase === 'buraco')
  }
}

// ---------- partida ----------
try {
  const cena = new Cena(tela)
  let antes = performance.now()
  const quadro = (agora: number) => {
    const ms = agora - antes
    antes = agora
    cena.ajustarQualidade(ms)
    avancar(Math.min(ms / 1000, 0.05))
    desenhar(cena)
    requestAnimationFrame(quadro)
  }
  requestAnimationFrame(quadro)
  // Só em desenvolvimento: avança o tempo da simulação, para testar com a aba parada.
  if (import.meta.env.DEV)
    Object.assign(window, {
      pular(segundos: number) {
        for (let t = 0; t < segundos; t += 1 / 60) avancar(1 / 60)
        desenhar(cena)
        return `${fase} ${tColapso.toFixed(2)} ${formatarMassa(massaEm(atual))}`
      },
    })
} catch (erro) {
  console.error(erro)
  document.body.dataset.fase = 'falha'
  el('falha').hidden = false
}
