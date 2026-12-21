import test from 'node:test'
import assert from 'node:assert/strict'
import {
  M_COLAPSO, M_DEUTERIO, M_HIDROGENIO, M_INICIAL, M_GIGANTE, M_LUA, M_TERRA, corpo, estagio, buracoNegro,
} from '../src/fisica.ts'
import { massaEm, paraPasso, PASSOS, pulaColapso } from '../src/escala.ts'
import { corDoCorpoNegro } from '../src/cor.ts'
import { formatarTemperatura, formatarMassa, formatarKm, formatarBrilho } from '../src/texto.ts'

const perto = (a: number, b: number, tol: number) =>
  assert.ok(Math.abs(a / b - 1) < tol, `${a} deveria ficar perto de ${b}`)

test('começa num asteroide de uns 500 metros', () => {
  const a = corpo(M_INICIAL)
  perto(a.raioKm * 2, 0.49, 0.01)
  perto(a.densidade, 1.19, 0.02)
  assert.ok(a.escape * 1000 < 0.3) // m/s: um pulo basta para sair dele
  assert.equal(estagio(M_INICIAL).id, 'asteroide')
})

test('a Terra sai como a Terra', () => {
  const t = corpo(M_TERRA)
  perto(t.raioKm, 6371, 0.001)
  perto(t.gravidadeTerra, 1, 0.01)
  perto(t.escape, 11.19, 0.01)
  perto(t.densidade, 5.51, 0.01)
})

test('o gigante gasoso segue os modelos', () => {
  const p = corpo(M_GIGANTE)
  perto(p.raioKm, 0.105 * 695700, 0.001)
  perto(p.temperaturaK, 129, 0.001)
})

test('o buraco negro é o último ponto da escala, e só ele', () => {
  assert.equal(massaEm(1), M_COLAPSO)
  assert.ok(massaEm((PASSOS - 1) / PASSOS) < M_COLAPSO)
  assert.equal(paraPasso(0.9999), PASSOS - 1)
  assert.equal(paraPasso(1), PASSOS)
})

test('a escala só cresce, do asteroide ao colapso', () => {
  perto(massaEm(0), M_INICIAL, 1e-9)
  for (let i = 1; i <= PASSOS; i++) assert.ok(massaEm(i / PASSOS) > massaEm((i - 1) / PASSOS))
})

test('o Sol sai como o Sol', () => {
  const s = corpo(1)
  perto(s.raioKm, 695700, 0.03)
  perto(s.temperaturaK, 5772, 0.01)
  perto(s.luminosidadeSol, 1, 0.05)
})

test('ganhar massa quase não aumenta um planeta gasoso, mas aumenta a gravidade', () => {
  const a = corpo(M_GIGANTE), b = corpo(30 * M_GIGANTE)
  assert.ok(b.raioKm < a.raioKm)
  assert.ok(b.gravidadeTerra > 30 * a.gravidadeTerra)
})

test('estrela supermassiva: cerca de 5.000 K e brilho perto do limite de Eddington', () => {
  const e = corpo(1e5)
  perto(e.temperaturaK, 5000, 0.01)
  const eddington = 3.8e4 * 1e5 // gás primordial, em sóis
  perto(e.luminosidadeSol, eddington, 0.25)
})

test('raio e temperatura são contínuos ao longo de toda a faixa', () => {
  let antes = corpo(M_INICIAL)
  for (let l = Math.log10(M_INICIAL); l < Math.log10(M_COLAPSO); l += 0.002) {
    const e = corpo(10 ** l)
    assert.ok(Math.abs(Math.log(e.raioKm / antes.raioKm)) < 0.08, `salto de raio em ${10 ** l}`)
    assert.ok(Math.abs(Math.log(e.temperaturaK / antes.temperaturaK)) < 0.08, `salto de T em ${10 ** l}`)
    antes = e
  }
})

test('os estágios mudam nos limites certos', () => {
  assert.equal(estagio(M_LUA).id, 'planeta-anao')
  assert.equal(estagio(M_TERRA).id, 'rochoso')
  assert.equal(estagio(17 * M_TERRA).id, 'envelope')
  assert.equal(estagio(M_GIGANTE).id, 'gigante-gasoso')
  assert.equal(estagio(M_DEUTERIO * 1.01).id, 'ana-marrom')
  assert.equal(estagio(M_HIDROGENIO * 1.01).id, 'ana-vermelha')
  assert.equal(estagio(1).id, 'tipo-sol')
  assert.equal(estagio(M_COLAPSO * 0.99).id, 'supermassiva')
})

test('buraco negro: 2,95 km de raio por sol, sombra 2,6 vezes maior', () => {
  const b = buracoNegro(1)
  perto(b.raioKm, 2.953, 0.001)
  perto(b.sombraKm, 2.953 * 2.598, 0.001)
})

test('cor do corpo negro: frio é vermelho, quente é azul, Sol é quase branco', () => {
  const [r1, , b1] = corDoCorpoNegro(2500).rgb
  assert.ok(r1 > 5 * b1)
  const [r2, , b2] = corDoCorpoNegro(30000).rgb
  assert.ok(b2 > r2 * 1.5)
  assert.ok(Math.min(...corDoCorpoNegro(5772).rgb) > 0.75)
})

test('números em português', () => {
  assert.equal(formatarMassa(M_INICIAL), '73 milhões de toneladas')
  assert.equal(formatarMassa(M_LUA), '1,0 Lua')
  assert.equal(formatarMassa(M_TERRA), '1,0 Terra')
  assert.equal(formatarMassa(0.05), '17 mil Terras')
  assert.equal(formatarKm(0.49), '490 m')
  assert.equal(formatarMassa(1), '1,0 sol')
  assert.equal(formatarMassa(2e5), '200 mil sóis')
  assert.equal(formatarKm(139822), '140 mil km')
  assert.equal(formatarKm(1.39e6), '1,4 milhão de km')
  assert.equal(formatarKm(1.6e11), '160 bilhões de km')
  assert.equal(formatarTemperatura(2.98e6), '3,0 milhões de °C')
  assert.equal(formatarTemperatura(124), '−150 °C')
  assert.equal(formatarBrilho(1), '1,0 Sol')
  assert.equal(formatarBrilho(1e-9), 'quase nenhum')
  assert.equal(formatarBrilho(1 / 2000), '1/2.000 do Sol')
})

test('só um clique direto no fim da escala pula o colapso', () => {
  assert.equal(pulaColapso(0.3, 1, true), true)
  assert.equal(pulaColapso(0.3, 1, false), false) // arrastando
  assert.equal(pulaColapso(0.99, 1, true), false) // último passo, vindo de perto
  assert.equal(pulaColapso(0.3, 0.9, true), false)
})
