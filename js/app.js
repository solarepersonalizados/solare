import { html, useState, useEffect, useRef, useCallback, Icone, Toasts, Carregando } from "./ui.js";
import { db, MODO_DEMO, TABELAS } from "./db.js";
import { Login } from "./pages/login.js";
import { Inicio } from "./pages/inicio.js";
import { Clientes } from "./pages/clientes.js";
import { Insumos, Produtos } from "./pages/itens.js";
import { Orcamentos } from "./pages/orcamentos.js";
import { Relatorios } from "./pages/relatorios.js";
import { Configuracoes } from "./pages/config.js";
import { Admin } from "./pages/admin.js";

const MENU = [
  { id: "inicio", rotulo: "Início", icone: "inicio", mobile: true },
  { id: "orcamentos", rotulo: "Orçamentos", icone: "orcamentos", mobile: true },
  { id: "clientes", rotulo: "Clientes", icone: "clientes", mobile: true },
  { id: "produtos", rotulo: "Produtos", icone: "produtos", mobile: true },
  { id: "insumos", rotulo: "Itens e preços", icone: "insumos" },
  { id: "relatorios", rotulo: "Relatórios", icone: "relatorios", mobile: true },
  { id: "config", rotulo: "Configurações", icone: "config" },
];
const PAGINAS = { inicio: Inicio, orcamentos: Orcamentos, clientes: Clientes, produtos: Produtos, insumos: Insumos, relatorios: Relatorios, config: Configuracoes };

// ---------- rota pelo #hash ----------
const lerRota = () => {
  const [pag, param] = (location.hash.replace(/^#\/?/, "") || "inicio").split("/");
  return { pag, param: param || null };
};
function useRota() {
  const [rota, setRota] = useState(lerRota);
  useEffect(() => {
    const h = () => { setRota(lerRota()); window.scrollTo(0, 0); };
    window.addEventListener("hashchange", h);
    return () => window.removeEventListener("hashchange", h);
  }, []);
  const ir = useCallback((caminho, substituir) => {
    const novo = "#/" + caminho;
    if (substituir) { history.replaceState(null, "", novo); setRota(lerRota()); }
    else location.hash = novo;
  }, []);
  return [rota, ir];
}

// ---------- dados da empresa + tempo real ----------
function useDados(ativo) {
  const [d, setD] = useState({ clientes: [], insumos: [], produtos: [], orcamentos: [], config: { taxa_cartao: 18, max_parcelas: 12, sinal_percentual: 50 }, carregado: false });
  const fila = useRef(new Set());
  const timer = useRef(null);

  const recarregar = useCallback(async (tabelas) => {
    try {
      const novos = {};
      await Promise.all(tabelas.map(async (t) => {
        novos[t] = t === "configuracoes" ? await db.getConfig() : await db.listar(t);
      }));
      if (novos.configuracoes) { novos.config = novos.configuracoes; delete novos.configuracoes; }
      setD((x) => ({ ...x, ...novos, carregado: true }));
    } catch (e) { console.error(e); }
  }, []);

  useEffect(() => {
    if (!ativo) return;
    recarregar([...TABELAS, "configuracoes"]);
    const sair = db.assinar((tabela) => {
      if (tabela === "tenants") return;
      (tabela === "*" ? [...TABELAS, "configuracoes"] : [tabela]).forEach((t) => fila.current.add(t));
      clearTimeout(timer.current);
      timer.current = setTimeout(() => { const t = [...fila.current]; fila.current.clear(); recarregar(t); }, 250);
    });
    // ao voltar para o app (celular), garante dados atualizados
    const vis = () => document.visibilityState === "visible" && recarregar([...TABELAS, "configuracoes"]);
    document.addEventListener("visibilitychange", vis);
    return () => { sair(); document.removeEventListener("visibilitychange", vis); };
  }, [ativo]);

  // atualização imediata após salvar (sem esperar o servidor)
  const aplicar = useCallback((tabela, row) => {
    setD((x) => {
      const lista = x[tabela] || [];
      const i = lista.findIndex((r) => r.id === row.id);
      const nova = i >= 0 ? lista.map((r) => (r.id === row.id ? { ...r, ...row } : r)) : [row, ...lista];
      return { ...x, [tabela]: nova };
    });
  }, []);

  return { ...d, aplicar };
}

// ---------- telas ----------
function Shell({ perfil, rota, ir, children }) {
  const admin = perfil.role === "platform_admin";
  const itens = admin ? [{ id: "admin", rotulo: "Contas", icone: "admin", mobile: true }] : MENU;
  const sair = () => db.sair();
  return html`
    <div class="shell">
      <aside class="lateral">
        <div class="marca">
          <img src="assets/simbolo.png" alt="" />
          <div><strong>SOLARE</strong><small>${admin ? "Administração" : "Personalizados"}</small></div>
        </div>
        <nav>
          ${itens.map((m) => html`
            <a key=${m.id} href=${"#/" + m.id} class=${"nav-item " + (rota.pag === m.id ? "ativo" : "")}>
              <${Icone} n=${m.icone} /> <span>${m.rotulo}</span>
            </a>`)}
        </nav>
        <div class="lateral-pe">
          <div class="usuario"><strong>${perfil.nome || perfil.email}</strong><small>${admin ? "Admin da plataforma" : perfil.empresa?.nome}</small></div>
          <button class="nav-item" onClick=${sair}><${Icone} n="sair" /> <span>Sair</span></button>
        </div>
      </aside>

      <header class="topo-mobile">
        <div class="marca"><img src="assets/simbolo.png" alt="" /><strong>SOLARE</strong></div>
        <div class="topo-acoes">
          ${!admin && html`<a href="#/insumos" class="btn-icone" aria-label="Itens e preços" title="Itens e preços"><${Icone} n="insumos" /></a>
          <a href="#/config" class="btn-icone" aria-label="Configurações"><${Icone} n="config" /></a>`}
          <button class="btn-icone" onClick=${sair} aria-label="Sair"><${Icone} n="sair" /></button>
        </div>
      </header>

      <main class="conteudo">
        ${MODO_DEMO && html`<div class="faixa-demo">Modo demonstração — configure o Supabase em <code>config.js</code> para usar de verdade.</div>`}
        ${children}
      </main>

      <nav class="nav-mobile">
        ${itens.filter((m) => m.mobile).map((m) => html`
          <a key=${m.id} href=${"#/" + m.id} class=${rota.pag === m.id || (m.id === "produtos" && rota.pag === "insumos") ? "ativo" : ""}>
            <${Icone} n=${m.icone} s=${22} /><span>${m.rotulo}</span>
          </a>`)}
      </nav>
    </div>`;
}

function Mensagem({ titulo, texto }) {
  return html`
    <div class="login-pagina">
      <div class="login-cartao">
        <img src="assets/logo.png" alt="Solare Personalizados" class="login-logo" />
        <h2 class="msg-titulo">${titulo}</h2>
        <p class="msg-texto">${texto}</p>
        <button class="btn largo" onClick=${() => db.sair()}>Sair</button>
      </div>
    </div>`;
}

function SemConexao() {
  return html`
    <div class="login-pagina">
      <div class="login-cartao">
        <img src="assets/logo.png" alt="Solare Personalizados" class="login-logo" />
        <h2 class="msg-titulo">Servidor não respondeu</h2>
        <p class="msg-texto">Verifique sua internet e tente de novo. Se continuar, avise o suporte.</p>
        <button class="btn primario largo" onClick=${() => location.reload()}>Tentar novamente</button>
      </div>
    </div>`;
}

function AreaEmpresa({ perfil }) {
  const [rota, ir] = useRota();
  const dados = useDados(true);
  const Pagina = PAGINAS[rota.pag] || Inicio;
  useEffect(() => { if (!PAGINAS[rota.pag]) ir("inicio", true); }, [rota.pag]);
  return html`
    <${Shell} perfil=${perfil} rota=${rota} ir=${ir}>
      ${!dados.carregado ? html`<${Carregando} />` : html`<${Pagina} dados=${dados} param=${rota.param} ir=${ir} perfil=${perfil} />`}
    <//>`;
}

function AreaAdmin({ perfil }) {
  const [rota, ir] = useRota();
  const [versao, setVersao] = useState(0);
  useEffect(() => { if (rota.pag !== "admin") ir("admin", true); }, [rota.pag]);
  useEffect(() => db.assinar((t) => (t === "tenants" || t === "*") && setVersao((v) => v + 1)), []);
  return html`<${Shell} perfil=${perfil} rota=${{ pag: "admin" }} ir=${ir}><${Admin} versao=${versao} /><//>`;
}

function App() {
  const [estado, setEstado] = useState({ carregando: true, perfil: null });

  const atualizarPerfil = useCallback(async () => {
    // se o servidor não responder em 15s, mostra aviso em vez de carregar para sempre
    const limite = (p) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error("TEMPO")), 15000))]);
    try {
      const s = await limite(db.getSession());
      if (!s) return setEstado({ carregando: false, perfil: null });
      const perfil = await limite(db.getPerfil());
      setEstado({ carregando: false, perfil });
    } catch (e) {
      console.error(e);
      setEstado({ carregando: false, perfil: null, semConexao: true });
    }
  }, []);

  useEffect(() => {
    atualizarPerfil();
    return db.onAuthChange(() => atualizarPerfil());
  }, []);

  const { carregando, perfil, semConexao } = estado;
  let tela;
  if (carregando) tela = html`<div class="tela-cheia"><${Carregando} /></div>`;
  else if (semConexao) tela = html`<${SemConexao} />`;
  else if (!perfil) tela = html`<${Login} />`;
  else if (perfil.role === "platform_admin") tela = html`<${AreaAdmin} perfil=${perfil} />`;
  else if (!perfil.role || !perfil.tenant_id) tela = html`<${Mensagem} titulo="Conta sem empresa" texto="Seu usuário ainda não está ligado a nenhuma empresa. Fale com o administrador." />`;
  else if (!perfil.empresa?.ativo) tela = html`<${Mensagem} titulo="Acesso suspenso" texto="O acesso desta conta está temporariamente bloqueado. Fale com o administrador." />`;
  else tela = html`<${AreaEmpresa} key=${perfil.id} perfil=${perfil} />`;

  return html`${tela}<${Toasts} />`;
}

ReactDOM.createRoot(document.getElementById("app")).render(html`<${App} />`);

// app instalável (PWA)
if ("serviceWorker" in navigator && location.protocol.startsWith("http")) {
  window.addEventListener("load", () => navigator.serviceWorker.register("sw.js").catch(() => {}));
}
