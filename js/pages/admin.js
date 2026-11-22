import { html, useState, useEffect, Modal, Campo, Cabecalho, Vazio, Icone, Carregando, toast, confirmar } from "../ui.js";
import { db } from "../db.js";
import { dataBR } from "../util.js";

// Painel do ADMIN DA PLATAFORMA
// Só cria e gerencia contas. NÃO tem acesso a clientes, orçamentos ou vendas.

function FormConta({ onFechar, onCriado }) {
  const [f, setF] = useState({ empresa: "", nome: "", email: "", senha: "" });
  const [salvando, setSalvando] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const gerar = () => setF({ ...f, senha: Math.random().toString(36).slice(2, 6) + "-" + Math.random().toString(36).slice(2, 6) });

  async function criar() {
    setSalvando(true);
    try { await db.criarConta({ ...f, email: f.email.trim().toLowerCase() }); toast("Conta criada!"); onCriado(f); onFechar(); }
    catch (e) { toast(e.message, "erro"); }
    finally { setSalvando(false); }
  }
  return html`
    <${Modal} titulo="Nova conta" onFechar=${onFechar}
      rodape=${html`<span class="espaco"></span><button class="btn" onClick=${onFechar}>Cancelar</button><button class="btn primario" onClick=${criar} disabled=${salvando}>${salvando ? "Criando..." : "Criar conta"}</button>`}>
      <div class="grade-form">
        <${Campo} rotulo="Nome da empresa *" cls="col-2"><input value=${f.empresa} onChange=${set("empresa")} autoFocus /><//>
        <${Campo} rotulo="Nome do usuário"><input value=${f.nome} onChange=${set("nome")} /><//>
        <${Campo} rotulo="E-mail de acesso *"><input type="email" value=${f.email} onChange=${set("email")} /><//>
        <${Campo} rotulo="Senha inicial *" cls="col-2" dica="Mínimo 6 caracteres. O usuário pode trocar depois em Configurações.">
          <div class="com-botao"><input value=${f.senha} onChange=${set("senha")} /><button class="btn" onClick=${gerar}>Gerar</button></div>
        <//>
      </div>
    <//>`;
}

function FormSenha({ usuario, onFechar }) {
  const [senha, setSenha] = useState("");
  async function salvar() {
    try { await db.redefinirSenha(usuario.id, senha); toast("Senha redefinida."); onFechar(); }
    catch (e) { toast(e.message, "erro"); }
  }
  return html`
    <${Modal} titulo="Redefinir senha" onFechar=${onFechar}
      rodape=${html`<span class="espaco"></span><button class="btn" onClick=${onFechar}>Cancelar</button><button class="btn primario" onClick=${salvar}>Salvar</button>`}>
      <p class="dica-bloco">${usuario.nome} · ${usuario.email}</p>
      <${Campo} rotulo="Nova senha"><input value=${senha} onChange=${(e) => setSenha(e.target.value)} autoFocus /><//>
    <//>`;
}

export function Admin({ versao }) {
  const [contas, setContas] = useState(null);
  const [criando, setCriando] = useState(false);
  const [senhaDe, setSenhaDe] = useState(null);
  const [criada, setCriada] = useState(null);

  const carregar = () => db.listarContas().then(setContas).catch((e) => toast(e.message, "erro"));
  useEffect(() => { carregar(); }, [versao]);

  async function alternar(t) {
    const acao = t.ativo ? "bloquear" : "liberar";
    if (!confirmar(`Deseja ${acao} o acesso de "${t.nome}"?`)) return;
    try { await db.setEmpresaAtiva(t.id, !t.ativo); toast(t.ativo ? "Acesso bloqueado." : "Acesso liberado."); carregar(); }
    catch (e) { toast(e.message, "erro"); }
  }
  async function excluir(t) {
    const nome = prompt(`ATENÇÃO: isso apaga a conta "${t.nome}" e TODOS os dados dela (clientes, orçamentos, vendas).\n\nPara confirmar, digite o nome da empresa:`);
    if (nome === null) return;
    if (nome.trim() !== t.nome) return toast("Nome não confere. Nada foi excluído.", "erro");
    try { await db.excluirConta(t.id); toast("Conta excluída."); carregar(); }
    catch (e) { toast(e.message, "erro"); }
  }

  return html`
    <${Cabecalho} titulo="Contas" sub="Painel do administrador">
      <button class="btn primario" onClick=${() => setCriando(true)}><${Icone} n="mais" s=${18} /> Nova conta</button>
    <//>

    <div class="alerta info">
      <${Icone} n="cadeado" s=${18} />
      <span>Como administrador você cria e gerencia acessos. Os dados de cada conta (clientes, orçamentos e vendas) são privados e não aparecem aqui.</span>
    </div>

    ${criada && html`
      <div class="alerta ok">
        <span><strong>Conta criada.</strong> Envie ao usuário: e-mail <code>${criada.email}</code> · senha <code>${criada.senha}</code></span>
        <button class="btn-icone" onClick=${() => setCriada(null)}><${Icone} n="fechar" s=${16} /></button>
      </div>`}

    ${contas === null ? html`<${Carregando} />`
      : contas.length === 0 ? html`<${Vazio} icone="admin" titulo="Nenhuma conta criada" texto="Crie a primeira conta para o cliente começar a usar." />`
      : html`
        <div class="lista">
          ${contas.map((t) => html`
            <div key=${t.id} class=${"linha estatica " + (t.ativo ? "" : "inativo")}>
              <div class="avatar">${t.nome.charAt(0).toUpperCase()}</div>
              <div class="linha-info">
                <strong>${t.nome} ${!t.ativo && html`<span class="etiqueta st-can">bloqueada</span>`}</strong>
                ${(t.usuarios || []).map((u) => html`<small key=${u.id}>${u.nome} · ${u.email} <button class="link" onClick=${() => setSenhaDe(u)}>redefinir senha</button></small>`)}
                <small>Criada em ${dataBR(t.created_at)}</small>
              </div>
              <div class="linha-acoes">
                <button class="btn pequeno" onClick=${() => alternar(t)}>${t.ativo ? "Bloquear" : "Liberar"}</button>
                <button class="btn-icone" title="Excluir conta" onClick=${() => excluir(t)}><${Icone} n="lixo" s=${18} /></button>
              </div>
            </div>`)}
        </div>`}

    ${criando && html`<${FormConta} onFechar=${() => setCriando(false)} onCriado=${(f) => { setCriada(f); carregar(); }} />`}
    ${senhaDe && html`<${FormSenha} usuario=${senhaDe} onFechar=${() => setSenhaDe(null)} />`}`;
}
