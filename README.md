# Simulador de buraco negro

Duas simulações que rodam no navegador. Na primeira, um asteroide ganha massa até virar planeta, estrela e, por fim, buraco negro. Na segunda, você solta ou dispara pedras em volta desse mesmo corpo e vê a gravidade agir.

![Buraco negro com o disco de gás em volta, a luz curvada e o Sol ao lado para comparação](docs/buraco-negro.jpg)

## Como rodar

Você precisa do [Node.js](https://nodejs.org) 22.18 ou mais novo.

```bash
git clone https://github.com/Aurinho007/simulador-buraco-negro.git
cd simulador-buraco-negro
npm install
npm run dev
```

Depois abra [localhost:5173](http://localhost:5173). A página se atualiza sozinha quando você edita o código.

| Comando | O que faz |
|---|---|
| `npm run dev` | Abre o servidor local |
| `npm test` | Roda os testes da física |
| `npm run build` | Confere os tipos e gera o site em `dist/` |
| `npm run preview` | Mostra o site gerado em `dist/` |

## Simulação de buraco negro

Em 3D. Clique em "Adicionar massa" para criar o corpo e use a escala embaixo:

- **Botões + e −:** mudam a massa aos poucos, com animação. Segure para continuar.
- **Clique na escala:** leva o corpo direto àquela massa.
- **Último ponto da escala:** é o buraco negro. Chegando pelo **+** ou arrastando, você vê a estrela colapsar. Com um clique direto, ele aparece na hora.

Arraste o espaço para girar a câmera e use a rolagem para aproximar. A comparação de tamanho (Lua, Terra, Sol e outras) pode ser arrastada para qualquer lugar da tela.

## Simulação de órbita

![Pedra em órbita em volta de um planeta rochoso, com os caminhos dos tiros mais fracos que caíram](docs/orbita.jpg)

Em 2D, com a mesma escala de massa. Há dois modos:

- **Soltar em órbita:** clique em qualquer ponto do espaço. A pedra sai dali, da direita para a esquerda.
- **Canhão de Newton:** a pedra sai de lado, sempre do mesmo lugar. Devagar, ela cai; mais rápido, cai mais longe; na velocidade certa, entra em órbita.

O controle de velocidade vai do repouso a 99,9% da velocidade da luz. A marca laranja é a velocidade de escape. A azul, que só aparece no canhão, é a da órbita em círculo. Quando uma pedra sai da tela, ela deixa de ser calculada.

## A física

| Faixa de massa | De onde vêm tamanho e temperatura |
|---|---|
| Asteroide a planeta | Corpos reais do Sistema Solar, com interpolação entre eles |
| 670 Terras a 0,1 sol | [Modelos de Baraffe e colegas](http://perso.ens-lyon.fr/isabelle.baraffe/COND03_models) para planetas gasosos e anãs marrons |
| 0,1 a 100 sóis | [Tabela de Pecaut e Mamajek](https://www.pas.rochester.edu/~emamajek/EEM_dwarf_UBVIJHK_colors_Teff.txt), extrapolada acima de 59 sóis |
| 300 a 200 mil sóis | [Hosokawa e colegas](https://arxiv.org/abs/1308.4457), para estrelas alimentadas sem parar |
| Colapso | [150 mil a 330 mil sóis](https://www.osti.gov/biblio/22654461-maximum-mass-accreting-primordial-supermassive-stars) nos cálculos publicados; aqui, 200 mil |

A luz em volta do buraco negro e o movimento das pedras seguem a relatividade geral, para um corpo sem rotação (métrica de Schwarzschild). Longe do buraco negro, o resultado é o mesmo da gravidade de Newton.

### O que é simplificado

- O interior da estrela não é simulado. Entre 100 e 300 sóis, os valores são interpolados.
- Estrelas comuns colapsam quando o combustível acaba. Aqui o colapso vem só da massa, o que os modelos preveem para estrelas gigantescas alimentadas muito rápido.
- O tempo é acelerado, e a textura das superfícies é ilustrativa.
- As pedras não puxam o corpo nem umas às outras, e não há atrito com atmosferas.

## O código

TypeScript puro com [Vite](https://vite.dev), sem framework. A página 3D usa WebGL2, e a 2D usa Canvas.

| Arquivo | Conteúdo |
|---|---|
| `index.html`, `src/main.ts` | Página da simulação de buraco negro |
| `2d.html`, `src/dois-d.ts` | Página da simulação de órbita |
| `src/fisica.ts` | Tamanho, temperatura e estágio do corpo em função da massa |
| `src/orbita.ts` | Movimento das pedras e escala do controle de velocidade |
| `src/escala.ts`, `src/regua.ts` | Escala de massa e o desenho dela |
| `src/cena.ts`, `src/shader.ts` | Desenho em 3D na placa de vídeo |
| `src/corpo2d.ts` | Desenho do corpo em 2D |
| `src/cor.ts`, `src/texto.ts` | Cor pela temperatura e formatação dos números |
| `tests/` | Testes da física, das escalas e dos textos |
