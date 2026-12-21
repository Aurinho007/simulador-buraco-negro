export const VERTICE = `#version 300 es
void main() {
  vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`

export const FRAGMENTO = `#version 300 es
precision highp float;
precision highp sampler2D;
out vec4 saida;

uniform vec2 uCentro;      // px
uniform float uMeia;       // px por unidade de p
uniform float uTempo;
uniform mat3 uCamera;      // direita, cima, frente
uniform sampler2D uPlanck; // x = log10(T), rgb = cor, a = ln(brilho visível)

uniform float uBuraco;     // 0 = corpo, 1 = buraco negro
uniform float uRaio;       // raio do corpo em unidades de p
uniform float uGiro;
uniform float uT;
uniform float uEmite;
uniform float uReflete;
uniform float uGranulo;
uniform float uGranuloEscala;
uniform float uManchas;
uniform float uHalo;
uniform float uForma;      // 1 = asteroide irregular, 0 = esfera
uniform float uCrateras;
uniform float uTom;        // 0 = rocha cinza, 1 = planeta rochoso
uniform float uGasoso;     // quanto as nuvens cobrem a rocha
uniform float uAtmos;

uniform float uDist;       // câmera, em raios do horizonte
uniform float uDisco;
uniform float uDiscoT;

const float FOCO = 2.2;
const float R_IN = 3.0;    // última órbita estável
const float R_FORA = 9.0;

float h13(vec3 p) {
  p = fract(p * 0.1031);
  p += dot(p, p.zyx + 31.32);
  return fract((p.x + p.y) * p.z);
}
vec3 h33(vec3 p) {
  p = fract(p * vec3(0.1031, 0.1030, 0.0973));
  p += dot(p, p.yxz + 33.33);
  return fract((p.xxy + p.yxx) * p.zyx);
}
float ruido(vec3 x) {
  vec3 i = floor(x), f = fract(x);
  f = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  return mix(
    mix(mix(h13(i), h13(i + vec3(1,0,0)), f.x), mix(h13(i + vec3(0,1,0)), h13(i + vec3(1,1,0)), f.x), f.y),
    mix(mix(h13(i + vec3(0,0,1)), h13(i + vec3(1,0,1)), f.x), mix(h13(i + vec3(0,1,1)), h13(i + vec3(1,1,1)), f.x), f.y),
    f.z);
}
float fbm(vec3 p) {
  float s = 0.0, a = 0.5;
  for (int i = 0; i < 5; i++) { s += a * ruido(p); p = p * 2.03 + 17.1; a *= 0.5; }
  return s;
}

vec4 planck(float T) {
  return texture(uPlanck, vec2((log(max(T, 101.0)) / log(10.0) - 2.0) / 5.0, 0.5));
}

// ---------- céu ----------
vec3 camada(vec3 d, float escala, float corte, float nitidez) {
  vec3 q = d * escala, c = floor(q), h = h33(c);
  if (h.z < corte) return vec3(0.0);
  vec3 h2 = h33(c + 71.7);
  float l = length(fract(q) - 0.5 - (h2 - 0.5) * 0.5);
  float forca = pow((h.z - corte) / (1.0 - corte), 3.0) * 1.1 + 0.12;
  return planck(mix(3200.0, 14000.0, h.x * h.x)).rgb * forca * exp(-l * l * nitidez);
}
vec3 ceu(vec3 d) {
  return camada(d, 34.0, 0.90, 1100.0) + camada(d + 3.7, 71.0, 0.88, 330.0) * 0.6;
}

// ---------- corpo ----------
const vec3 LUZ = vec3(-0.46, 0.30, 0.84);
vec3 paraObjeto(vec3 v) {
  vec3 q = uCamera * vec3(v.xy, -v.z);
  float s = sin(uGiro), c = cos(uGiro);
  return vec3(c * q.x + s * q.z, q.y, -s * q.x + c * q.z);
}

// ---------- rocha ----------
float crateras(vec3 d, float escala) {
  vec3 q = d * escala, base = floor(q - 0.5);
  float h = 0.0;
  for (int i = 0; i < 8; i++) {
    vec3 id = base + vec3(i & 1, (i >> 1) & 1, i >> 2), s = h33(id + escala);
    float raio = 0.12 + 0.33 * s.x * s.y;
    float r = length(q - id - 0.5 - (s - 0.5) * 0.5) / raio;
    if (r < 1.8) h += raio * (min(0.0, r * r - 1.0) + 0.35 * exp(-(r - 1.0) * (r - 1.0) * 26.0));
  }
  return h / escala;
}
float forma(vec3 d) {
  return uForma * ((ruido(d * 1.5 + 4.2) - 0.5) * 0.68 + (ruido(d * 3.3 + 9.0) - 0.5) * 0.30);
}
float relevo(vec3 d) {
  float h = uForma > 0.001 ? forma(d) : 0.0;
  if (uCrateras > 0.001)
    h += uCrateras * ((crateras(d, 1.9) + crateras(d, 4.3) + crateras(d, 9.7)) * 0.75 + (fbm(d * 5.0) - 0.5) * 0.09);
  return h;
}
vec3 normalRocha(vec3 d) {
  const float e = 0.006;
  float h = relevo(d);
  vec3 g = vec3(
    relevo(normalize(d + vec3(e, 0, 0))), relevo(normalize(d + vec3(0, e, 0))), relevo(normalize(d + vec3(0, 0, e)))) - h;
  g /= e;
  return normalize(d * (1.0 + h) - (g - d * dot(g, d)));
}
vec3 rocha(vec3 q, vec3 luz) {
  float m1 = fbm(q * 2.1 + 3.0), m2 = fbm(q * 8.0 + 1.0);
  vec3 cinza = mix(vec3(0.10, 0.092, 0.085), vec3(0.30, 0.275, 0.25), smoothstep(0.25, 0.75, m2));
  vec3 planeta = mix(vec3(0.085, 0.066, 0.060), vec3(0.40, 0.265, 0.165), smoothstep(0.36, 0.60, m1)) * (0.65 + 0.7 * m2);
  float l = max(0.0, dot(normalRocha(q), luz));
  return mix(cinza, planeta, uTom) * (0.012 + 1.9 * l);
}

vec3 pele(vec3 q, float mu) {
  vec3 Lo = normalize(paraObjeto(LUZ));
  float cobre = smoothstep(1.0 - uGasoso * 1.25, 1.25 - uGasoso * 1.25, fbm(q * vec3(2.6, 5.0, 2.6) + uTempo * 0.012));
  if (cobre < 0.001) return rocha(q, Lo);

  // Nuvens em faixas: aparecem em planetas e anãs marrons.
  vec3 w = vec3(fbm(q * vec3(2.5, 7.0, 2.5) + uTempo * 0.010), fbm(q * vec3(5.0, 14.0, 5.0) + 9.0), 0.0) - 0.5;
  float lat = q.y + w.x * 0.075 + w.y * 0.045;
  float faixa = 0.5 + 0.5 * sin(lat * 13.0 + 1.9 * sin(lat * 5.0 + 0.8) + 0.7);
  float fio = fbm(vec3(q.x * 3.0, lat * 44.0, q.z * 3.0));
  float nuvem = clamp(faixa * 0.75 + (fio - 0.45) * 0.9, 0.0, 1.0);

  vec3 cor = vec3(0.0);
  if (uReflete > 0.001) {
    // Gigante gasoso genérico: névoa azul-acinzentada com fios de nuvem cor de areia.
    vec3 alb = mix(vec3(0.120, 0.185, 0.225), vec3(0.47, 0.54, 0.56), nuvem);
    alb = mix(alb, vec3(0.52, 0.44, 0.33), smoothstep(0.52, 0.80, fio) * smoothstep(0.25, 0.75, faixa) * 0.65);
    alb = mix(alb, vec3(0.17, 0.235, 0.27), smoothstep(0.55, 0.98, abs(q.y)) * 0.8);
    float luz = smoothstep(-0.25, 1.0, dot(q, Lo));
    cor += alb * (0.02 + 1.5 * luz) * (0.35 + 0.65 * mu) * uReflete;
    if (cobre < 0.999) cor = mix(rocha(q, Lo), cor, cobre);
  }
  if (uEmite > 0.001) {
    vec3 g = q * uGranuloEscala;
    vec3 dobra = vec3(fbm(g + uTempo * 0.05), fbm(g + 31.0 - uTempo * 0.04), fbm(g + 57.0)) - 0.5;
    float conv = fbm(g + dobra * 1.8 + vec3(0.0, uTempo * 0.03, 0.0)) - 0.47;
    float mancha = smoothstep(0.66, 0.76, fbm(q * 3.4 + 40.0 + uTempo * 0.004)) * smoothstep(0.85, 0.4, abs(q.y));
    float T = uT * (1.0 + conv * uGranulo) * (1.0 - mancha * uManchas);
    T *= 1.0 + (0.5 - nuvem) * 0.12 * uReflete;           // calor escapa entre as nuvens
    T *= pow(0.4 + 0.6 * mu, 0.25);                       // escurecimento de borda (Eddington)
    vec4 c = planck(T);
    cor += c.rgb * min(4.0, exp(c.a - planck(uT).a)) * uEmite;
  }
  return cor;
}

/** Corpo irregular: anda ao longo do raio até encostar na superfície deformada. */
vec4 irregular(vec2 p) {
  vec3 o = paraObjeto(vec3(p / uRaio, 1.7)), f = paraObjeto(vec3(0.0, 0.0, -1.0));
  float t = 0.0, menor = 1e3, px = 1.0 / (uMeia * uRaio);
  vec3 perto = o;
  for (int i = 0; i < 56; i++) {
    vec3 x = o + f * t;
    float r = length(x), d = r - 1.0 - forma(x / r);
    if (d < menor) { menor = d; perto = x; }
    if (d < 0.001 || t > 3.4) break;
    t += d * 0.6;
  }
  float cobre = clamp(1.0 - menor / px, 0.0, 1.0);
  if (cobre <= 0.0) return vec4(0.0);
  return vec4(rocha(normalize(perto), normalize(paraObjeto(LUZ))), cobre);
}

vec3 corpo(vec2 p) {
  float r = length(p), rr = r / uRaio, px = 1.0 / uMeia;
  vec3 fundo = ceu(normalize(uCamera * vec3(p, FOCO)));
  if (uForma > 0.001) {
    if (rr > 1.65) return fundo;
    vec4 c = irregular(p);
    return mix(fundo, c.rgb, c.a);
  }
  float dentro = smoothstep(uRaio + px, uRaio - px, r);
  vec3 cor = fundo * (1.0 - dentro) * mix(1.0, 0.45, uHalo);
  if (dentro > 0.0) {
    float mu = sqrt(max(0.0, 1.0 - rr * rr));
    vec3 q = paraObjeto(normalize(vec3(p / uRaio, mu)));
    cor += pele(q, mu) * dentro;
  }
  if (uAtmos > 0.001) {
    float lado = smoothstep(-0.35, 1.0, dot(p / max(r, 1e-4), normalize(LUZ.xy)));
    float fina = rr < 1.0 ? pow(rr, 14.0) * 0.55 : exp(-(rr - 1.0) * 42.0);
    cor += vec3(0.13, 0.29, 0.62) * uAtmos * fina * (0.02 + 0.7 * lado);
  }
  vec3 luz = planck(uT).rgb;
  float fora = max(0.0, rr - 1.0) * (1.0 - dentro);
  float ponto = 0.012 / (r * r * 40.0 + 0.012);
  cor += luz * uHalo * (1.0 - dentro) * (0.55 * exp(-fora * 9.0) + 0.22 * exp(-fora * 2.3) + 0.35 * ponto);
  return cor;
}

// ---------- buraco negro ----------
vec4 disco(vec3 x, vec3 v) {
  float r = length(x);
  if (r < R_IN || r > R_FORA) return vec4(0.0);
  float vel = sqrt(0.5 / (r - 1.0));
  vec3 er = x / r, ef = normalize(vec3(-x.z, 0.0, x.x));
  // direção real do fóton (o raio é traçado de trás para a frente)
  vec3 k = -v;
  float kr = dot(k, er);
  k = normalize(k + er * kr * (1.0 / sqrt(1.0 - 1.0 / r) - 1.0));
  float g = sqrt(1.0 - 1.0 / r) * sqrt(1.0 - vel * vel) / (1.0 - vel * dot(k, ef));

  float perfil = pow(R_IN / r, 0.75) * pow(max(0.0, 1.0 - sqrt(R_IN / r)), 0.25) / 0.488;
  float T = uDiscoT * max(perfil, 0.02);
  // Lei de Planck: I/ν³ é invariante, então o brilho visto é o de um corpo negro a g·T.
  vec4 c = planck(g * T);
  float brilho = exp(c.a - planck(uDiscoT).a);

  // Rotação diferencial, em duas fases para o padrão não se enrolar sem fim.
  float om = sqrt(0.5 / (r * r * r)) * 4.0, fio = 0.0;
  for (int i = 0; i < 2; i++) {
    float f = fract(uTempo / 16.0 + float(i) * 0.5);
    float a = atan(x.z, x.x) - om * (f - 0.5) * 16.0;
    fio += fbm(vec3(cos(a) * 1.6, sin(a) * 1.6, r * 3.4 + float(i) * 13.0)) * (1.0 - abs(2.0 * f - 1.0));
  }
  float gas = smoothstep(0.22, 0.72, fio);
  float borda = smoothstep(R_IN, R_IN + 0.25, r) * smoothstep(R_FORA, R_FORA - 4.0, r);
  float alfa = borda * mix(0.45, 1.0, gas);
  return vec4(c.rgb * brilho * mix(0.10, 1.25, gas), alfa) * uDisco;
}

vec3 buraco(vec2 p) {
  vec3 fr = uCamera[2];
  vec3 dir = normalize(uCamera * vec3(p, FOCO));
  vec3 lado = uCamera[0] * p.x + uCamera[1] * p.y;
  float b = length(lado) / FOCO * uDist;
  const float LONGE = 30.0;
  vec3 x, v;
  if (uDist > LONGE) {
    if (b > LONGE * 0.98) {
      // Longe do buraco basta o desvio fraco: 2 Rs / b.
      return ceu(normalize(dir - normalize(lado) * 2.0 / b));
    }
    v = fr;
    x = lado / FOCO * uDist - fr * sqrt(LONGE * LONGE - b * b);
  } else {
    x = -fr * uDist;
    v = normalize(lado + fr * FOCO * sqrt(1.0 - 1.0 / uDist));
  }
  vec3 L = cross(x, v);
  float h2 = dot(L, L);
  vec3 cor = vec3(0.0);
  float passa = 1.0, nevoa = 0.0;
  bool caiu = false;
  for (int i = 0; i < 260; i++) {
    float r2 = dot(x, x), r = sqrt(r2);
    if (r < 1.01) { caiu = true; break; }
    if (r > LONGE + 1.0 && dot(x, v) > 0.0) break;
    float dt = r * clamp(0.035 + 0.012 * r, 0.05, 0.16);
    dt = min(dt, max(0.05, abs(x.y) * 0.6 + 0.12));
    if (r > R_FORA + 2.0) dt = r * 0.12;
    vec3 a = -1.5 * h2 * x / (r2 * r2 * r);
    vec3 vm = v + a * dt * 0.5;
    vec3 nx = x + vm * dt;
    float n2 = dot(nx, nx);
    v = vm - 0.75 * h2 * nx / (n2 * n2 * sqrt(n2)) * dt;
    if (x.y * nx.y < 0.0) {
      vec4 d = disco(mix(x, nx, x.y / (x.y - nx.y)), normalize(vm));
      cor += d.rgb * passa * (d.a > 0.0 ? d.a / max(uDisco, 0.001) : 0.0);
      passa *= 1.0 - clamp(d.a, 0.0, 1.0) * 0.92;
    }
    float rm = sqrt(n2);
    nevoa += dt * exp(-abs(nx.y) * 3.5) * smoothstep(2.2, 4.0, rm) * smoothstep(R_FORA + 1.0, 4.0, rm) * passa;
    x = nx;
  }
  cor += planck(uDiscoT).rgb * nevoa * 0.022 * uDisco;
  if (!caiu) cor += ceu(normalize(v)) * passa;
  return cor;
}

void main() {
  vec2 p = (gl_FragCoord.xy - uCentro) / uMeia;
  vec3 c = uBuraco > 0.5 ? buraco(p) : corpo(p);
  // Exposição pelo canal mais forte: preserva a cor e só clareia para o branco no excesso.
  float m = max(max(c.r, c.g), max(c.b, 1e-6)) * 1.35;
  float t = 1.0 - exp(-m);
  c = mix(c * 1.35 / m * t, vec3(t), 0.7 * smoothstep(1.0, 3.2, m));
  c = mix(12.92 * c, 1.055 * pow(max(c, 0.0), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
  c += (h13(vec3(gl_FragCoord.xy, 1.0)) - 0.5) / 255.0;
  saida = vec4(c, 1.0);
}`
