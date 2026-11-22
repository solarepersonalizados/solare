import { html, useState, useMemo, Modal, Campo, Cabecalho, Vazio, Icone, toast, confirmar } from "../ui.js";
import { db } from "../db.js";
import { brl, ehVenda } from "../util.js";

const VAZIO = { nome: "", telefone: "", email: "", documento: "", endereco: "", observacoes: "" };

export function FormCliente({ cliente, onFechar, onSalvo }) {
  const [f, setF] = useState({ ...VAZIO, ...(cliente || {}) });
  const [salvando, setSalvando] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  async function salvar() {
    if (!f.nome.trim()) return toast("Informe o nome do cliente.", "erro");
    setSalvando(true);
    try {
      const salvo = await db.salvar("clientes", { ...f, nome: f.nome.trim() });
      toast("Cliente salvo.");
      onSalvo?.(salvo);
      onFechar();
    } catch (e) { toast(e.message, "erro"); }
    finally { setSalvando(false); }
  }
  async function excluir() {
    if (!confirmar(`Excluir o cliente "${f.nome}"? Os orçamentos dele continuam salvos, mas sem cliente vinculado.`)) return;
    try { await db.excluir("clientes", f.id); toast("Cliente excluído."); onFechar(); }
    catch (e) { toast(e.message, "erro"); }
  }

  return html`
    <${Modal} titulo=${f.id ? "Editar cliente" : "Novo cliente"} onFechar=${onFechar}
      rodape=${html`
        ${f.id && html`<button class="btn perigo-texto" onClick=${excluir}><${Icone} n="lixo" s=${18} /> Excluir</button>`}
        <span class="espaco"></span>
        <button class="btn" onClick=${onFechar}>Cancelar</button>
        <button class="btn primario" onClick=${salvar} disabled=${salvando}>${salvando ? "Salvando..." : "Salvar"}</button>`}>
      <div class="grade-form">
        <${Campo} rotulo="Nome *" cls="col-2"><input value=${f.nome} onChange=${set("nome")} autoFocus /><//>
        <${Campo} rotulo="Telefone / WhatsApp"><input value=${f.telefone || ""} onChange=${set("telefone")} inputmode="tel" /><//>
        <${Campo} rotulo="E-mail"><input type="email" value=${f.email || ""} onChange=${set("email")} /><//>
        <${Campo} rotulo="CPF / CNPJ"><input value=${f.documento || ""} onChange=${set("documento")} /><//>
        <${Campo} rotulo="Endereço"><input value=${f.endereco || ""} onChange=${set("endereco")} /><//>
        <${Campo} rotulo="Observações" cls="col-2"><textarea rows="3" value=${f.observacoes || ""} onChange=${set("observacoes")}></textarea><//>
      </div>
    <//>`;
}

export function Clientes({ dados }) {
  const [busca, setBusca] = useState("");
  const [editando, setEditando] = useState(null);

  const resumo = useMemo(() => {
    const m = {};
    dados.orcamentos.filter(ehVenda).forEach((o) => {
      if (!o.cliente_id) return;
      m[o.cliente_id] = m[o.cliente_id] || { qtd: 0, total: 0 };
      m[o.cliente_id].qtd++; m[o.cliente_id].total += Number(o.total_final) || 0;
    });
    return m;
  }, [dados.orcamentos]);

  const lista = dados.clientes.filter((c) => {
    const q = busca.toLowerCase().trim();
    return !q || [c.nome, c.telefone, c.email, c.documento].some((v) => (v || "").toLowerCase().includes(q));
  });

  return html`
    <${Cabecalho} titulo="Clientes" sub=${`${dados.clientes.length} cadastrado(s)`}>
      <button class="btn primario" onClick=${() => setEditando({})}><${Icone} n="mais" s=${18} /> Novo cliente</button>
    <//>

    ${dados.clientes.length > 0 && html`
      <div class="busca"><${Icone} n="busca" s=${18} /><input placeholder="Buscar por nome, telefone, e-mail..." value=${busca} onChange=${(e) => setBusca(e.target.value)} /></div>`}

    ${dados.clientes.length === 0
      ? html`<${Vazio} icone="clientes" titulo="Nenhum cliente ainda" texto="Cadastre seus clientes para usar nos orçamentos."
          acao=${html`<button class="btn primario" onClick=${() => setEditando({})}>Cadastrar cliente</button>`} />`
      : html`
        <div class="lista">
          ${lista.map((c) => html`
            <button key=${c.id} class="linha" onClick=${() => setEditando(c)}>
              <div class="avatar">${c.nome.charAt(0).toUpperCase()}</div>
              <div class="linha-info">
                <strong>${c.nome}</strong>
                <small>${[c.telefone, c.email].filter(Boolean).join(" · ") || "Sem contato"}</small>
              </div>
              <div class="linha-valor">
                ${resumo[c.id] ? html`<strong>${brl(resumo[c.id].total)}</strong><small>${resumo[c.id].qtd} compra(s)</small>` : html`<small>Sem compras</small>`}
              </div>
            </button>`)}
          ${lista.length === 0 && html`<p class="nada">Nenhum cliente encontrado.</p>`}
        </div>`}

    ${editando && html`<${FormCliente} cliente=${editando} onFechar=${() => setEditando(null)} />`}`;
}
