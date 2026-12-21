import test from 'node:test'
import assert from 'node:assert/strict'
import { M_COLAPSO, M_TERRA, corpo } from '../src/fisica.ts'
import {
  C, V_MAX, avancar, daRegua, energia, escalaDeTempo, escapa, lancarParaEsquerda, naRegua, noControle, outraPonta, periodo, ritmoVisivel, gmDe, lancar, prever, rsDe, vCircular, vEscape, velocidade, type Pedra,
} from '../src/orbita.ts'
import { formatarRapidez, formatarTempo } from '../src/texto.ts'

const perto = (a: number, b: number, tol: number) =>
  assert.ok(Math.abs(a / b - 1) < tol, `${a} deveria ficar perto de ${b}`)
const raio = (p: Pedra) => Math.hypot(p.x, p.y)

const GM = gmDe(M_TERRA)
const TERRA = () => 6371
const PONTO = () => 0
const BN = gmDe(M_COLAPSO)
const RS = rsDe(BN)

test('órbita baixa da Terra: 7,67 km/s e volta em 92 minutos', () => {
  const v = vCircular(6771, GM)!
  perto(v, 7.67, 0.002)
  const p = lancar(6771, 0, v, 90, GM)
  avancar(p, 92.4 * 60, GM, TERRA, false)
  assert.ok(Math.hypot(p.x - 6771, p.y) < 60)
  perto(raio(p), 6771, 1e-4)
})

test('pedra solta parada cai e bate na velocidade certa', () => {
  const p = lancar(20000, 0, 0, 90, GM)
  assert.equal(avancar(p, 1e5, GM, TERRA, false), 'caiu')
  perto(velocidade(p, GM), Math.sqrt(2 * GM * (1 / 6371 - 1 / 20000)), 0.03)
})

test('acima da velocidade de fuga vai embora; abaixo, volta', () => {
  perto(vEscape(6371, GM), 11.19, 0.002)
  const foge = lancar(10000, 0, vEscape(10000, GM) * 1.02, 90, GM)
  assert.ok(energia(foge, GM) > 1)
  avancar(foge, 3e6, GM, TERRA, false)
  assert.ok(raio(foge) > 1e6)
  assert.ok(energia(lancar(10000, 0, vEscape(10000, GM) * 0.9, 90, GM), GM) < 1)
})

test('energia e órbita se conservam por 100 voltas', () => {
  const p = lancar(20000, 0, vCircular(20000, GM)! * 0.8, 90, GM)
  const e0 = velocidade(p, GM) ** 2 / 2 - GM / raio(p)
  avancar(p, 100 * 2 * Math.PI * Math.sqrt(20000 ** 3 / GM), GM, PONTO, false)
  perto(velocidade(p, GM) ** 2 / 2 - GM / raio(p), e0, 1e-3)
})

test('a velocidade pedida é a velocidade da pedra, até perto da luz', () => {
  for (const f of [0.1, 0.5, 0.9]) perto(velocidade(lancar(5 * RS, 0, f * C, 40, BN), BN), f * C, 1e-9)
})

test('perto do buraco negro a órbita gira, como na relatividade geral', () => {
  const r0 = 200 * RS
  const p = lancar(r0, 0, vCircular(r0, BN)! * 0.9, 90, BN)
  // Acha a passagem seguinte pelo ponto mais distante.
  let antes = raio(p), subindo = false, angulo = 0
  const dt = (2 * Math.PI * Math.sqrt(r0 ** 3 / BN)) / 20000
  for (let i = 0; i < 40000; i++) {
    avancar(p, dt, BN, PONTO, true)
    const r = raio(p)
    if (r > antes) subindo = true
    else if (subindo) { angulo = Math.atan2(p.y, p.x); break }
    antes = r
  }
  const semi = 1 / (2 / r0 - (0.9 ** 2) / r0), e = r0 / semi - 1
  perto(angulo, (6 * Math.PI * BN) / (C * C * semi * (1 - e * e)), 0.08)
})

test('a última órbita estável fica a 3 raios do horizonte', () => {
  const cutuca = (r: number) => {
    const p = lancar(r * RS, 0, vCircular(r * RS, BN)! * 0.995, 90, BN)
    return avancar(p, (4000 * RS) / C, BN, () => RS, true)
  }
  assert.equal(cutuca(4), 'livre')
  assert.equal(cutuca(2.6), 'engolida')
  assert.equal(vCircular(1.4 * RS, BN), null)
})

test('a previsão segue o mesmo caminho da pedra', () => {
  const p = lancar(20000, 0, 3, 90, GM)
  const t = escalaDeTempo(6371, GM) * 4
  const caminho = prever(p, GM, TERRA, false, t, 100)
  avancar(p, t, GM, TERRA, false)
  assert.ok(Math.hypot(caminho.at(-2)! - p.x, caminho.at(-1)! - p.y) < 50)
})

test('todos os corpos têm um ritmo de tempo utilizável', () => {
  for (const m of [3.7e-20, 1e-10, M_TERRA, 1, 1e5]) {
    const t = escalaDeTempo(corpo(m).raioKm, gmDe(m))
    assert.ok(t > 0 && Number.isFinite(t))
  }
  assert.equal(formatarRapidez(5.2e-5), '0,052 m/s')
  assert.equal(formatarRapidez(7.67), '7,7 km/s')
  assert.equal(formatarRapidez(0.31 * C), '31% da luz')
  assert.equal(formatarRapidez(0.999 * C), '99,9% da luz')
  assert.equal(formatarTempo(4.8e-5), '48 microssegundos')
  assert.equal(formatarTempo(0.03), '30 milissegundos')
  assert.equal(formatarTempo(24), '24 segundos')
  assert.equal(formatarTempo(6.7 * 3600), '6,7 horas')
  assert.equal(formatarTempo(60 * 86400), '60 dias')
  assert.equal(formatarTempo(3 * 365.25 * 86400), '3,0 anos')
})

test('pedra presa a um asteroide não é dada como fugitiva', () => {
  const gm = gmDe(3.7e-20), r = 2
  assert.equal(escapa(lancar(r, 0, vEscape(r, gm) * 0.97, 90, gm), gm), false)
  assert.equal(escapa(lancar(r, 0, vEscape(r, gm) * 1.03, 90, gm), gm), true)
  assert.equal(escapa(lancar(r, 0, vEscape(r, gm), 90, gm), gm), true)
  assert.equal(escapa(lancar(6 * RS, 0, vEscape(6 * RS, BN) * 0.97, 90, BN), BN), false)
  assert.equal(escapa(lancar(6 * RS, 0, vEscape(6 * RS, BN), 90, BN), BN), true)
})

// Velocidade de órbita a 5 raios: asteroide, Terra, Sol, estrela supermassiva e buraco negro.
const REFERENCIAS = [3.7e-20, M_TERRA, 1, 1.9e5].map((m) => vCircular(5 * corpo(m).raioKm, gmDe(m))!)
REFERENCIAS.push(vCircular(5 * RS, BN)!)

test('controle de velocidade: zero é parada, o topo é 99,9% da luz', () => {
  for (const ref of REFERENCIAS) {
    assert.equal(daRegua(0, ref), 0)
    perto(daRegua(1, ref), 0.999 * C, 1e-9)
  }
})

test('controle de velocidade: cada passo soma mais que o anterior', () => {
  for (const ref of REFERENCIAS)
    for (let i = 2; i <= 100; i++) {
      const [a, b, c] = [i - 2, i - 1, i].map((k) => daRegua(k / 100, ref))
      assert.ok(c - b > b - a, `passo ${i} com referência ${ref}`)
    }
})

test('controle de velocidade: suave até a metade, e só dispara perto da luz', () => {
  const passoEm = (t: number, ref: number) => daRegua(t + 0.005, ref) - daRegua(t - 0.005, ref)
  for (const ref of REFERENCIAS) {
    // Na primeira metade, o último passo soma no máximo umas 3 vezes o que soma o primeiro.
    assert.ok(passoEm(0.49, ref) < 3.5 * passoEm(0.01, ref))
    assert.ok(daRegua(0.5, ref) < 2.5 * ref)
    // Sem tranco na metade: a inclinação é a mesma logo antes e logo depois.
    const inclinacao = (t: number) => (daRegua(t + 1e-5, ref) - daRegua(t - 1e-5, ref)) / 2e-5
    perto(inclinacao(0.5001), inclinacao(0.4999), 0.02)
  }
  // Fora do buraco negro, cada passo da segunda metade multiplica mais que o anterior.
  for (const ref of REFERENCIAS.slice(0, -1))
    for (let i = 52; i <= 100; i++) {
      const [x, y, z] = [i - 2, i - 1, i].map((k) => daRegua(k / 100, ref))
      assert.ok(z / y > y / x, `passo ${i} com referência ${ref}`)
    }
})

test('controle de velocidade: a órbita fica numa posição fácil de acertar', () => {
  for (const ref of REFERENCIAS) assert.ok(daRegua(0.3, ref) < ref && ref < daRegua(0.75, ref))
})

test('pedras rápidas atravessam a tela num tempo visível, e as mais rápidas parecem mais rápidas', () => {
  for (const ref of REFERENCIAS) {
    const kmPorPx = 1, ritmo = 200 / ref // órbita a 200 pixels por segundo
    let antes = 0
    for (let i = 1; i <= 50; i++) {
      const v = daRegua(i / 50, ref)
      const naTela = (v * ritmoVisivel(v, kmPorPx, ritmo)) / kmPorPx
      assert.ok(naTela > antes && naTela <= 1000.001, `${naTela} depois de ${antes}`)
      antes = naTela
    }
  }
  assert.equal(ritmoVisivel(0, 1, 7), 7)
  assert.ok(V_MAX < C)
})

test('toda pedra sai da direita para a esquerda, com a velocidade pedida', () => {
  for (const [gm, r] of [[GM, 30000], [BN, 6 * RS]] as const)
    for (const [x, y] of [[1, -1], [-1, -0.5], [0, 1], [1, 0], [-1, 0]])
      for (const v of [2, 0.5 * C]) {
        const p = lancarParaEsquerda(x * r, y * r, v, gm)
        assert.ok(p.ux < 0 && Math.abs(p.uy / p.ux) < 1e-9)
        perto(velocidade(p, gm), v, 1e-9)
      }
})

test('do canto superior direito: parada cai em linha reta no corpo; no máximo, cruza a tela', () => {
  const x = 100000, y = -50000
  const parada = lancarParaEsquerda(x, y, 0, GM)
  avancar(parada, 20000, GM, TERRA, false)
  assert.ok(raio(parada) < Math.hypot(x, y))
  perto(parada.y / parada.x, y / x, 1e-9)
  const rapida = lancarParaEsquerda(x, y, V_MAX, GM)
  avancar(rapida, (2 * x) / C, GM, TERRA, false)
  perto(rapida.x, -x, 0.01)
  perto(rapida.y, y, 0.01)
})

test('a marca de escape fica no ponto exato: abaixo dela a pedra volta, nela e acima não', () => {
  const corpos = [3.7e-20, M_TERRA, 1, 1.9e5].map((m) => ({ gm: gmDe(m), R: corpo(m).raioKm }))
  corpos.push({ gm: BN, R: RS })
  for (const { gm, R } of corpos) {
    const ref = vCircular(5 * R, gm)!
    for (const n of [2, 5, 20]) {
      const fuga = vEscape(n * R, gm), marca = naRegua(fuga, ref)
      perto(daRegua(marca, ref), fuga, 1e-9)
      const foge = (t: number) => escapa(lancarParaEsquerda(0, -n * R, noControle(t, ref, fuga), gm), gm)
      assert.equal(noControle(Math.round(marca * 1000) / 1000, ref, fuga), fuga)
      assert.equal(foge(marca - 0.01), false)
      assert.equal(foge(marca), true)
      assert.equal(foge(marca + 0.01), true)
    }
    assert.equal(noControle(0, ref, vEscape(5 * R, gm)), 0)
  }
})

test('quem atravessa a superfície no fim de um passo já conta como queda', () => {
  const p = lancar(6500, 0, 0, 90, GM)
  for (let i = 0; i < 2000; i++) {
    const destino = avancar(p, 0.7, GM, TERRA, false)
    if (destino === 'caiu') return
    assert.ok(raio(p) > TERRA(), 'dentro da Terra e ainda livre')
  }
  assert.fail('não caiu')
})

// O canhão de Newton em cada corpo: distância ao centro e raio da superfície.
const CANHOES = [3.7e-20, M_TERRA, 1, 1.9e5].map((m) => {
  const R = corpo(m).raioKm
  return { gm: gmDe(m), R, r: 1.35 * R, buraco: false }
})
CANHOES.push({ gm: BN, R: RS, r: 5 * RS, buraco: true })

/** Dispara de lado e acompanha por `voltas` períodos: destino, ângulo percorrido e extremos. */
function disparar({ gm, R, r, buraco }: (typeof CANHOES)[0], v: number, voltas = 1) {
  const p = lancarParaEsquerda(0, -r, v, gm), n = 4000 * voltas
  let angulo = 0, menor = r, maior = r, destino = 'livre'
  for (let i = 0; i < n && destino === 'livre'; i++) {
    const a = Math.atan2(p.y, p.x)
    destino = avancar(p, periodo(r, gm) / 4000, gm, () => R, buraco)
    const d = Math.atan2(p.y, p.x) - a
    angulo += Math.abs(Math.atan2(Math.sin(d), Math.cos(d)))
    menor = Math.min(menor, raio(p))
    maior = Math.max(maior, raio(p))
  }
  return { destino, angulo, menor, maior }
}

test('canhão: quanto mais rápido, mais longe cai, até entrar em órbita', () => {
  for (const canhao of CANHOES) {
    const orbita = vCircular(canhao.r, canhao.gm)!
    let antes = -1
    for (const f of [0, 0.2, 0.4, 0.6, 0.8, 0.9]) {
      const tiro = disparar(canhao, f * orbita, 3)
      assert.notEqual(tiro.destino, 'livre', `${f} da velocidade de órbita`)
      assert.ok(tiro.angulo > antes)
      antes = tiro.angulo
    }
    const volta = disparar(canhao, orbita)
    assert.equal(volta.destino, 'livre')
    perto(volta.angulo, 2 * Math.PI, 2e-3)
    perto(volta.menor, canhao.r, 2e-3)
    perto(volta.maior, canhao.r, 2e-3)
  }
})

test('canhão: o outro extremo do caminho é o previsto, também perto do buraco negro', () => {
  for (const canhao of CANHOES) {
    const { gm, r } = canhao, orbita = vCircular(r, gm)!, fuga = vEscape(r, gm)
    for (const v of [orbita * 0.97, orbita * 1.03, orbita * 1.12]) {
      const { menor, maior } = disparar(canhao, v, 4)
      perto(v < orbita ? menor : maior, outraPonta(r, v, gm)!, 3e-3)
    }
    assert.equal(outraPonta(r, fuga, gm), Infinity)
    assert.ok(outraPonta(r, fuga * 0.98, gm)! < Infinity)
    assert.equal(outraPonta(r, 0, gm), 0)
  }
  assert.equal(outraPonta(5 * RS, vCircular(5 * RS, BN)! * 0.9, BN), null) // cai no buraco negro
})

test('o controle encaixa na órbita e no escape, e as duas marcas não se misturam', () => {
  for (const { gm, r } of CANHOES) {
    const orbita = vCircular(r, gm)!, fuga = vEscape(r, gm)
    const [a, b] = [naRegua(orbita, orbita), naRegua(fuga, orbita)]
    assert.ok(b - a > 0.07)
    assert.equal(noControle(Math.round(a * 1000) / 1000, orbita, fuga, orbita), orbita)
    assert.equal(noControle(Math.round(b * 1000) / 1000, orbita, fuga, orbita), fuga)
    assert.ok(noControle((a + b) / 2, orbita, fuga, orbita) < fuga)
  }
})
