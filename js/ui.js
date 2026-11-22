// Componentes visuais reutilizáveis
export const { useState, useEffect, useMemo, useRef, useCallback, Fragment } = React;
export const html = htm.bind(React.createElement);

// ---------- Ícones (traço fino, combinando com o logo) ----------
const P = {
  inicio: "M3 11.5 12 4l9 7.5M5.5 10v9.5h13V10",
  clientes: "M16 19v-1.5a3.5 3.5 0 0 0-3.5-3.5h-5A3.5 3.5 0 0 0 4 17.5V19M10 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Zm10 8v-1.5a3.5 3.5 0 0 0-2.5-3.35M15.5 4.15a3.5 3.5 0 0 1 0 6.7",
  orcamentos: "M7 3.5h7.5L19 8v12.5H7zM14.5 3.5V8H19M10 12.5h6M10 16h6",
  insumos: "M4 7.5 12 3.5l8 4-8 4zM4 12l8 4 8-4M4 16.5l8 4 8-4",
  produtos: "M12 3.5 20 8v8l-8 4.5L4 16V8zM4 8l8 4.5L20 8M12 12.5v8",
  relatorios: "M4.5 19.5h15M7 16v-4M11 16V8M15 16v-6M19 16V5",
  config: "M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Zm7.4-3a7.4 7.4 0 0 0-.1-1.2l2-1.6-2-3.4-2.4 1a7.5 7.5 0 0 0-2-1.2L14.5 3h-5l-.4 2.6a7.5 7.5 0 0 0-2 1.2l-2.4-1-2 3.4 2 1.6a7.4 7.4 0 0 0 0 2.4l-2 1.6 2 3.4 2.4-1a7.5 7.5 0 0 0 2 1.2l.4 2.6h5l.4-2.6a7.5 7.5 0 0 0 2-1.2l2.4 1 2-3.4-2-1.6c.1-.4.1-.8.1-1.2Z",
  admin: "M12 3.5 19 6v5.5c0 4.3-3 7.7-7 9-4-1.3-7-4.7-7-9V6zM9 12l2 2 4-4",
  sair: "M14 4.5h4.5v15H14M10 16l4-4-4-4M14 12H4",
  mais: "M12 5v14M5 12h14",
  lixo: "M5 7h14M10 11v6M14 11v6M6.5 7l1 12.5h9l1-12.5M9.5 7V4.5h5V7",
  editar: "M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4",
  fechar: "M6 6l12 12M18 6 6 18",
  imprimir: "M7 9V4h10v5M7 17H5v-6.5h14V17h-2M7 14.5h10V20H7z",
  busca: "M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14Zm9 2-4-4",
  voltar: "M15 5l-7 7 7 7",
  check: "M5 12.5l4.5 4.5L19 7.5",
  chave: "M14.5 9.5a4.5 4.5 0 1 0-4 4.47V14l1.5 1.5L10.5 17l1.5 1.5-1.5 1.5H8v-6",
  cadeado: "M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3",
};
export const Icone = ({ n, s = 20 }) =>
  html`<svg class="ico" width=${s} height=${s} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d=${P[n]} /></svg>`;

// ---------- Toast ----------
let _toast = () => {};
export const toast = (msg, tipo = "ok") => _toast({ msg, tipo, id: Date.now() });
export function Toasts() {
  const [itens, set] = useState([]);
  useEffect(() => {
    _toast = (t) => {
      set((x) => [...x, t]);
      setTimeout(() => set((x) => x.filter((i) => i.id !== t.id)), 3200);
    };
  }, []);
  return html`<div class="toasts">${itens.map((t) => html`<div key=${t.id} class=${"toast " + t.tipo}>${t.msg}</div>`)}</div>`;
}

// ---------- Modal ----------
export function Modal({ titulo, onFechar, children, rodape, largo }) {
  useEffect(() => {
    const h = (e) => e.key === "Escape" && onFechar();
    window.addEventListener("keydown", h);
    document.body.classList.add("modal-aberto");
    return () => { window.removeEventListener("keydown", h); document.body.classList.remove("modal-aberto"); };
  }, []);
  return html`
    <div class="modal-fundo" onMouseDown=${(e) => e.target === e.currentTarget && onFechar()}>
      <div class=${"modal " + (largo ? "largo" : "")} role="dialog" aria-modal="true">
        <header class="modal-topo">
          <h3>${titulo}</h3>
          <button class="btn-icone" onClick=${onFechar} aria-label="Fechar"><${Icone} n="fechar" /></button>
        </header>
        <div class="modal-corpo">${children}</div>
        ${rodape && html`<footer class="modal-rodape">${rodape}</footer>`}
      </div>
    </div>`;
}

// ---------- Campos ----------
export const Campo = ({ rotulo, dica, children, cls = "" }) => html`
  <label class=${"campo " + cls}>
    <span class="rotulo">${rotulo}</span>
    ${children}
    ${dica && html`<small class="dica">${dica}</small>`}
  </label>`;

// campo de dinheiro: aceita vírgula
export function InputMoeda({ valor, onMudar, placeholder = "0,00", autoFocus, id }) {
  const [txt, setTxt] = useState(valor === "" || valor == null ? "" : String(valor).replace(".", ","));
  useEffect(() => {
    const atual = parseFloat(String(txt).replace(/\./g, "").replace(",", ".")) || 0;
    if ((Number(valor) || 0) !== atual) setTxt(valor === "" || valor == null ? "" : String(valor).replace(".", ","));
  }, [valor]);
  return html`
    <div class="input-moeda">
      <span>R$</span>
      <input id=${id} inputmode="decimal" placeholder=${placeholder} value=${txt} autoFocus=${autoFocus}
        onChange=${(e) => {
          const v = e.target.value.replace(/[^\d,.]/g, "");
          setTxt(v);
          const n = v.includes(",") ? parseFloat(v.replace(/\./g, "").replace(",", ".")) : parseFloat(v);
          onMudar(isNaN(n) ? "" : n);
        }} />
    </div>`;
}

export const Vazio = ({ icone = "orcamentos", titulo, texto, acao }) => html`
  <div class="vazio">
    <div class="vazio-ico"><${Icone} n=${icone} s=${34} /></div>
    <h4>${titulo}</h4>
    ${texto && html`<p>${texto}</p>`}
    ${acao}
  </div>`;

export const Carregando = () => html`<div class="carregando"><span></span><span></span><span></span></div>`;

export const Cabecalho = ({ titulo, sub, children }) => html`
  <div class="pag-topo">
    <div>
      <h1>${titulo}</h1>
      ${sub && html`<p class="sub">${sub}</p>`}
    </div>
    <div class="pag-acoes">${children}</div>
  </div>`;

export const confirmar = (msg) => window.confirm(msg);
