// =====================================================================
//  Camada de dados — Supabase (produção) ou Demonstração (localStorage)
// =====================================================================
import { uid, hojeISO, mesAtual, r2 } from "./util.js";

const CFG = window.SOLARE_CONFIG || {};
export const MODO_DEMO = !CFG.SUPABASE_URL || !CFG.SUPABASE_ANON_KEY;

const TABELAS = ["clientes", "insumos", "produtos", "orcamentos"];
const ORDEM = {
  clientes: ["nome", true],
  insumos: ["nome", true],
  produtos: ["nome", true],
  orcamentos: ["created_at", false],
};

// pequenos "ouvintes" locais (para atualizar a tela após salvar)
const ouvintes = new Set();
const avisar = (tabela) => ouvintes.forEach((cb) => cb(tabela));

const traduzErro = (msg = "") => {
  const m = String(msg);
  if (/Invalid login credentials/i.test(m)) return "E-mail ou senha incorretos.";
  if (/Email not confirmed/i.test(m)) return "E-mail ainda não confirmado.";
  if (/already been registered|already registered|duplicate/i.test(m)) return "Este e-mail já está cadastrado.";
  if (/Failed to fetch|NetworkError/i.test(m)) return "Sem conexão com o servidor. Verifique sua internet.";
  if (/row-level security/i.test(m)) return "Sem permissão para esta ação.";
  return m || "Erro inesperado.";
};
const falha = (e) => { throw new Error(traduzErro(e?.message || e)); };

// =====================================================================
//  SUPABASE
// =====================================================================
function criarSupabase() {
  const sb = window.supabase.createClient(CFG.SUPABASE_URL, CFG.SUPABASE_ANON_KEY, {
    auth: { persistSession: true, autoRefreshToken: true },
  });
  let tenantId = null;

  const limpar = (row) => {
    const { id, tenant_id, created_at, updated_at, numero, ...dados } = row;
    return { id, dados };
  };

  async function invocar(body) {
    const { data, error } = await sb.functions.invoke("admin-contas", { body });
    if (error) {
      let msg = error.message;
      try { const b = await error.context.json(); msg = b.error || msg; } catch (_) {}
      falha(msg);
    }
    if (data?.error) falha(data.error);
    return data;
  }

  return {
    async getSession() {
      const { data } = await sb.auth.getSession();
      return data.session;
    },
    onAuthChange(cb) {
      // só reage a entrar/sair (evita buscar o perfil duas vezes ao abrir)
      const { data } = sb.auth.onAuthStateChange((evento, s) => {
        if (evento === "SIGNED_IN" || evento === "SIGNED_OUT" || evento === "USER_UPDATED") cb(s);
      });
      return () => data.subscription.unsubscribe();
    },
    async entrar(email, senha) {
      const { error } = await sb.auth.signInWithPassword({ email: email.trim(), password: senha });
      if (error) falha(error);
    },
    async sair() { await sb.auth.signOut(); tenantId = null; },
    async alterarSenha(senha) {
      const { error } = await sb.auth.updateUser({ password: senha });
      if (error) falha(error);
    },
    async getPerfil() {
      const { data: s } = await sb.auth.getUser();
      if (!s?.user) return null;
      const { data, error } = await sb
        .from("profiles").select("*, empresa:tenants(id,nome,ativo)").eq("id", s.user.id).maybeSingle();
      if (error) falha(error);
      if (!data) return { id: s.user.id, email: s.user.email, role: null };
      tenantId = data.tenant_id;
      return data;
    },

    async listar(tabela) {
      const [col, asc] = ORDEM[tabela];
      const { data, error } = await sb.from(tabela).select("*").order(col, { ascending: asc });
      if (error) falha(error);
      return data || [];
    },
    async salvar(tabela, row) {
      const { id, dados } = limpar(row);
      const q = id
        ? sb.from(tabela).update(dados).eq("id", id).select().single()
        : sb.from(tabela).insert(dados).select().single();
      const { data, error } = await q;
      if (error) falha(error);
      avisar(tabela);
      return data;
    },
    async excluir(tabela, id) {
      const { error } = await sb.from(tabela).delete().eq("id", id);
      if (error) falha(error);
      avisar(tabela);
    },
    async getConfig() {
      const { data, error } = await sb.from("configuracoes").select("*").maybeSingle();
      if (error) falha(error);
      return data || { taxa_cartao: 18, max_parcelas: 12, sinal_percentual: 50 };
    },
    async salvarConfig(cfg) {
      const { taxa_cartao, max_parcelas, sinal_percentual } = cfg;
      const { error } = await sb.from("configuracoes")
        .upsert({ tenant_id: tenantId, taxa_cartao, max_parcelas, sinal_percentual, updated_at: new Date().toISOString() });
      if (error) falha(error);
      avisar("configuracoes");
    },
    assinar(cb) {
      ouvintes.add(cb);
      const canal = sb.channel("solare-" + uid())
        .on("postgres_changes", { event: "*", schema: "public" }, (p) => cb(p.table))
        .subscribe();
      return () => { ouvintes.delete(cb); sb.removeChannel(canal); };
    },

    // ---------- ADMIN DA PLATAFORMA ----------
    async listarContas() {
      const { data, error } = await sb.from("tenants")
        .select("id,nome,ativo,created_at, usuarios:profiles(id,nome,email)")
        .order("created_at", { ascending: false });
      if (error) falha(error);
      return data || [];
    },
    criarConta: (d) => invocar({ action: "criar", ...d }),
    redefinirSenha: (user_id, senha) => invocar({ action: "redefinir_senha", user_id, senha }),
    excluirConta: (tenant_id) => invocar({ action: "excluir", tenant_id }),
    async setEmpresaAtiva(id, ativo) {
      const { error } = await sb.from("tenants").update({ ativo }).eq("id", id);
      if (error) falha(error);
      avisar("tenants");
    },
  };
}

// =====================================================================
//  DEMONSTRAÇÃO (tudo no navegador — para ver o sistema funcionando)
// =====================================================================
const CHAVE = "solare_demo_v1";
const CHAVE_SESSAO = "solare_demo_sessao";

function mesAnterior() {
  const [y, m] = mesAtual().split("-").map(Number);
  const d = new Date(y, m - 2, 12);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-12`;
}

function seed() {
  const ins = (nome, unidade, valor) => ({ id: uid(), tenant_id: "t1", nome, unidade, valor_unitario: valor, ativo: true, created_at: new Date().toISOString() });
  const folha = ins("Folha", "un", 0.5);
  const lam = ins("Laminação", "un", 1.0);
  const imp = ins("Impressão", "un", 1.5);
  const enc = ins("Encadernação", "un", 6.0);
  const fita = ins("Fita de cetim", "m", 0.8);
  const capa = ins("Capa dura", "un", 4.0);
  const insumos = [folha, lam, imp, enc, fita, capa];

  const comp = (i, qtd) => ({ insumo_id: i.id, nome: i.nome, unidade: i.unidade, valor_unitario: i.valor_unitario, qtd });
  const produtos = [
    { id: uid(), tenant_id: "t1", nome: "Caixinha personalizada", descricao: "Caixinha para lembrancinha", mao_de_obra: 2, componentes: [{ insumo_id: folha.id, qtd: 2 }, { insumo_id: lam.id, qtd: 1 }] },
    { id: uid(), tenant_id: "t1", nome: "Caderno personalizado", descricao: "Caderno com capa personalizada", mao_de_obra: 15, componentes: [{ insumo_id: enc.id, qtd: 1 }, { insumo_id: imp.id, qtd: 1 }] },
  ];

  const cli = (nome, telefone) => ({ id: uid(), tenant_id: "t1", nome, telefone, email: "", documento: "", endereco: "", observacoes: "", created_at: new Date().toISOString() });
  const ana = cli("Ana Paula Ribeiro", "(11) 98888-1111");
  const ju = cli("Juliana Costa", "(11) 97777-2222");
  const mar = cli("Marcos Vinícius", "(11) 96666-3333");

  const orc = (n, c, itens, mo, forma, parcelas, status, data_venda, extra = {}) => {
    const sub = r2(itens.reduce((s, it) => s + it.quantidade * it.componentes.reduce((a, x) => a + x.qtd * x.valor_unitario, 0), 0));
    const total = r2(sub + mo);
    const total_final = forma === "cartao" ? r2(total * 1.18) : total;
    return {
      id: uid(), tenant_id: "t1", numero: n, cliente_id: c.id, descricao: "", itens,
      subtotal_itens: sub, mao_de_obra: mo, total, forma_pagamento: forma, parcelas, taxa_cartao: 18,
      total_final, sinal_percentual: 50, sinal_valor: r2(total_final / 2), sinal_pago: status !== "orcamento",
      restante_pago: status === "entregue", status, data_venda, data_entrega: null, observacoes: "",
      created_at: new Date((data_venda || hojeISO()) + "T12:00:00").toISOString(), updated_at: new Date().toISOString(),
      ...extra,
    };
  };
  const caixinha = (q) => ({ id: uid(), produto_id: produtos[0].id, nome: "Caixinha personalizada", quantidade: q, componentes: [comp(folha, 2), comp(lam, 1)] });
  const caderno = (q) => ({ id: uid(), produto_id: produtos[1].id, nome: "Caderno personalizado", quantidade: q, componentes: [comp(enc, 1), comp(imp, 1)] });

  const orcamentos = [
    orc(1, mar, [caixinha(30)], 70, "pix", 1, "entregue", mesAnterior()),
    orc(2, ana, [caixinha(20)], 60, "pix", 1, "aprovado", hojeISO(), { descricao: "Lembrancinhas aniversário 1 ano", data_entrega: hojeISO() }),
    orc(3, ju, [caderno(1)], 35, "cartao", 3, "entregue", hojeISO(), { descricao: "Caderno personalizado — tema floral" }),
    orc(4, mar, [caixinha(50), caderno(2)], 120, "pix", 1, "orcamento", null),
  ];

  return {
    tenants: [
      { id: "t1", nome: "Solare Personalizados", ativo: true, created_at: new Date().toISOString() },
      { id: "t2", nome: "Ateliê Exemplo", ativo: false, created_at: new Date().toISOString() },
    ],
    usuarios: [
      { id: "u1", tenant_id: "t1", nome: "Usuário Solare", email: "contato@solare.demo", role: "owner" },
      { id: "u2", tenant_id: "t2", nome: "Ateliê Exemplo", email: "atelie@exemplo.demo", role: "owner" },
      { id: "u0", tenant_id: null, nome: "Admin", email: "admin@solare.demo", role: "platform_admin" },
    ],
    configuracoes: { taxa_cartao: 18, max_parcelas: 12, sinal_percentual: 50 },
    clientes: [ana, ju, mar], insumos, produtos, orcamentos,
  };
}

function criarDemo() {
  const ler = () => {
    try { const s = JSON.parse(localStorage.getItem(CHAVE)); if (s) return s; } catch (_) {}
    const s = seed(); localStorage.setItem(CHAVE, JSON.stringify(s)); return s;
  };
  const gravar = (s) => localStorage.setItem(CHAVE, JSON.stringify(s));
  const espera = () => new Promise((r) => setTimeout(r, 120));
  const sessao = () => sessionStorage.getItem(CHAVE_SESSAO);
  const authCbs = new Set();
  const emitirAuth = () => authCbs.forEach((cb) => cb(sessao() ? { demo: true } : null));

  return {
    async getSession() { return sessao() ? { demo: true } : null; },
    onAuthChange(cb) { authCbs.add(cb); return () => authCbs.delete(cb); },
    async entrar(email, senha) {
      await espera();
      if (!email || !senha) falha("Informe e-mail e senha.");
      sessionStorage.setItem(CHAVE_SESSAO, /admin/i.test(email) ? "admin" : "owner");
      emitirAuth();
    },
    async entrarDemo(papel) { sessionStorage.setItem(CHAVE_SESSAO, papel); emitirAuth(); },
    async sair() { sessionStorage.removeItem(CHAVE_SESSAO); emitirAuth(); },
    async alterarSenha() { await espera(); },
    async getPerfil() {
      const s = ler();
      const papel = sessao();
      if (!papel) return null;
      const u = s.usuarios.find((x) => (papel === "admin" ? x.role === "platform_admin" : x.id === "u1"));
      return { ...u, empresa: s.tenants.find((t) => t.id === u.tenant_id) || null };
    },
    async listar(tabela) {
      await espera();
      const [col, asc] = ORDEM[tabela];
      return [...ler()[tabela]].sort((a, b) => {
        const r = String(a[col] ?? "").localeCompare(String(b[col] ?? ""), "pt-BR");
        return asc ? r : -r;
      });
    },
    async salvar(tabela, row) {
      await espera();
      const s = ler();
      const lista = s[tabela];
      let salvo;
      if (row.id && lista.some((x) => x.id === row.id)) {
        const i = lista.findIndex((x) => x.id === row.id);
        salvo = { ...lista[i], ...row, updated_at: new Date().toISOString() };
        lista[i] = salvo;
      } else {
        salvo = { ...row, id: uid(), tenant_id: "t1", created_at: new Date().toISOString() };
        if (tabela === "orcamentos") salvo.numero = Math.max(0, ...lista.map((x) => x.numero || 0)) + 1;
        lista.push(salvo);
      }
      gravar(s); avisar(tabela);
      return salvo;
    },
    async excluir(tabela, id) {
      await espera();
      const s = ler();
      s[tabela] = s[tabela].filter((x) => x.id !== id);
      if (tabela === "clientes") s.orcamentos.forEach((o) => { if (o.cliente_id === id) o.cliente_id = null; });
      gravar(s); avisar(tabela);
    },
    async getConfig() { return ler().configuracoes; },
    async salvarConfig(cfg) {
      await espera();
      const s = ler();
      s.configuracoes = { taxa_cartao: cfg.taxa_cartao, max_parcelas: cfg.max_parcelas, sinal_percentual: cfg.sinal_percentual };
      gravar(s); avisar("configuracoes");
    },
    assinar(cb) {
      ouvintes.add(cb);
      // simula o "tempo real": outra aba alterou → atualiza esta
      const h = (e) => { if (e.key === CHAVE) cb("*"); };
      window.addEventListener("storage", h);
      return () => { ouvintes.delete(cb); window.removeEventListener("storage", h); };
    },

    async listarContas() {
      await espera();
      const s = ler();
      return s.tenants.map((t) => ({ ...t, usuarios: s.usuarios.filter((u) => u.tenant_id === t.id) }));
    },
    async criarConta({ empresa, nome, email, senha }) {
      await espera();
      if (!empresa || !email || !senha) falha("Preencha empresa, e-mail e senha.");
      if (senha.length < 6) falha("A senha precisa ter pelo menos 6 caracteres.");
      const s = ler();
      if (s.usuarios.some((u) => u.email === email)) falha("Este e-mail já está cadastrado.");
      const t = { id: uid(), nome: empresa, ativo: true, created_at: new Date().toISOString() };
      s.tenants.unshift(t);
      s.usuarios.push({ id: uid(), tenant_id: t.id, nome: nome || empresa, email, role: "owner" });
      gravar(s); avisar("tenants");
    },
    async redefinirSenha() { await espera(); },
    async excluirConta(tenant_id) {
      await espera();
      if (tenant_id === "t1") falha("Na demonstração, a empresa principal não pode ser excluída.");
      const s = ler();
      s.tenants = s.tenants.filter((t) => t.id !== tenant_id);
      s.usuarios = s.usuarios.filter((u) => u.tenant_id !== tenant_id);
      gravar(s); avisar("tenants");
    },
    async setEmpresaAtiva(id, ativo) {
      await espera();
      const s = ler();
      const t = s.tenants.find((x) => x.id === id); if (t) t.ativo = ativo;
      gravar(s); avisar("tenants");
    },
    resetarDemo() { localStorage.removeItem(CHAVE); location.reload(); },
  };
}

export const db = MODO_DEMO ? criarDemo() : criarSupabase();
export { TABELAS };
