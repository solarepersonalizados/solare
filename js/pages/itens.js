import { html, useState, Modal, Campo, Cabecalho, Vazio, Icone, InputMoeda, toast, confirmar } from "../ui.js";
import { db } from "../db.js";
import { brl, nfmt, num, r2 } from "../util.js";

// =====================================================================
//  ITENS / PROCESSOS (preço por unidade)
// =====================================================================
function FormInsumo({ item, onFechar }) {
  const [f, setF] = useState({ nome: "", unidade: "un", valor_unitario: "", ativo: true, ...item });
  const [salvando, setSalvando] = useState(false);

  async function salvar() {
    if (!f.nome.trim()) return toast("Informe o nome do item.", "erro");
    setSalvando(true);
    try {
      await db.salvar("insumos", { ...f, nome: f.nome.trim(), valor_unitario: num(f.valor_unitario) });
      toast("Item salvo."); onFechar();
    } catch (e) { toast(e.message, "erro"); }
    finally { setSalvando(false); }
  }
  async function excluir() {
    if (!confirmar(`Excluir "${f.nome}"? Orçamentos já feitos não mudam. Produtos que usam este item vão perdê-lo da composição.`)) return;
    try { await db.excluir("insumos", f.id); toast("Item excluído."); onFechar(); }
    catch (e) { toast(e.message, "erro"); }
  }

  return html`
    <${Modal} titulo=${f.id ? "Editar item" : "Novo item / processo"} onFechar=${onFechar}
      rodape=${html`
        ${f.id && html`<button class="btn perigo-texto" onClick=${excluir}><${Icone} n="lixo" s=${18} /> Excluir</button>`}
        <span class="espaco"></span>
        <button class="btn" onClick=${onFechar}>Cancelar</button>
        <button class="btn primario" onClick=${salvar} disabled=${salvando}>Salvar</button>`}>
      <div class="grade-form">
        <${Campo} rotulo="Nome *" cls="col-2" dica="Ex.: Folha, Laminação, Impressão, Encadernação">
          <input value=${f.nome} onChange=${(e) => setF({ ...f, nome: e.target.value })} autoFocus />
        <//>
        <${Campo} rotulo="Valor por unidade">
          <${InputMoeda} valor=${f.valor_unitario} onMudar=${(v) => setF({ ...f, valor_unitario: v })} />
        <//>
        <${Campo} rotulo="Unidade" dica="un, folha, m, cm...">
          <input value=${f.unidade} onChange=${(e) => setF({ ...f, unidade: e.target.value })} />
        <//>
        <label class="check col-2">
          <input type="checkbox" checked=${f.ativo} onChange=${(e) => setF({ ...f, ativo: e.target.checked })} />
          <span>Ativo (aparece para escolher nos orçamentos)</span>
        </label>
      </div>
    <//>`;
}

export function Insumos({ dados }) {
  const [editando, setEditando] = useState(null);
  return html`
    <${Cabecalho} titulo="Itens e preços" sub="Materiais e processos com valor por unidade">
      <button class="btn primario" onClick=${() => setEditando({})}><${Icone} n="mais" s=${18} /> Novo item</button>
    <//>
    ${dados.insumos.length === 0
      ? html`<${Vazio} icone="insumos" titulo="Nenhum item cadastrado" texto="Cadastre folha, laminação, impressão, encadernação... com o valor de cada unidade." acao=${html`<button class="btn primario" onClick=${() => setEditando({})}>Cadastrar item</button>`} />`
      : html`
        <div class="tabela-caixa">
          <table class="tabela">
            <thead><tr><th>Item</th><th>Unidade</th><th class="dir">Valor unitário</th></tr></thead>
            <tbody>
              ${dados.insumos.map((i) => html`
                <tr key=${i.id} class=${"clicavel " + (i.ativo ? "" : "inativo")} onClick=${() => setEditando(i)}>
                  <td><strong>${i.nome}</strong>${!i.ativo && html` <span class="etiqueta st-can">inativo</span>`}</td>
                  <td>${i.unidade}</td>
                  <td class="dir">${brl(i.valor_unitario)}</td>
                </tr>`)}
            </tbody>
          </table>
        </div>`}
    ${editando && html`<${FormInsumo} item=${editando} onFechar=${() => setEditando(null)} />`}`;
}

// =====================================================================
//  PRODUTOS (modelos: composição por unidade)
// =====================================================================
export const custoProduto = (p, insumos) =>
  r2((p.componentes || []).reduce((s, c) => {
    const i = insumos.find((x) => x.id === c.insumo_id);
    return s + (i ? num(i.valor_unitario) * num(c.qtd) : 0);
  }, 0));

export function EditorComponentes({ componentes, insumos, onMudar, comPreco }) {
  const ativos = insumos.filter((i) => i.ativo);
  const atualizar = (idx, campo, valor) => {
    const novo = componentes.map((c, i) => (i === idx ? { ...c, [campo]: valor } : c));
    if (campo === "insumo_id" && comPreco) {
      const ins = insumos.find((x) => x.id === valor);
      if (ins) novo[idx] = { ...novo[idx], nome: ins.nome, unidade: ins.unidade, valor_unitario: num(ins.valor_unitario) };
    }
    onMudar(novo);
  };
  const precoDe = (c) => comPreco ? num(c.valor_unitario) : num(insumos.find((x) => x.id === c.insumo_id)?.valor_unitario);

  return html`
    <div class="componentes">
      ${componentes.map((c, idx) => html`
        <div class="comp-linha" key=${idx}>
          <select value=${c.insumo_id || ""} onChange=${(e) => atualizar(idx, "insumo_id", e.target.value)}>
            <option value="">Escolha o item...</option>
            ${ativos.map((i) => html`<option key=${i.id} value=${i.id}>${i.nome} — ${brl(i.valor_unitario)}/${i.unidade}</option>`)}
            ${c.insumo_id && !ativos.some((i) => i.id === c.insumo_id) && html`<option value=${c.insumo_id}>${c.nome || "Item removido"}</option>`}
          </select>
          <div class="comp-qtd">
            <input type="number" min="0" step="any" value=${c.qtd} onChange=${(e) => atualizar(idx, "qtd", e.target.value)} />
            <span>por un.</span>
          </div>
          <span class="comp-sub">${brl(precoDe(c) * num(c.qtd))}</span>
          <button class="btn-icone" title="Remover" onClick=${() => onMudar(componentes.filter((_, i) => i !== idx))}><${Icone} n="lixo" s=${18} /></button>
        </div>`)}
      <button class="btn pequeno" onClick=${() => onMudar([...componentes, { insumo_id: "", qtd: 1 }])}><${Icone} n="mais" s=${16} /> Adicionar item</button>
    </div>`;
}

function FormProduto({ produto, insumos, onFechar }) {
  const [f, setF] = useState({ nome: "", descricao: "", mao_de_obra: "", componentes: [{ insumo_id: "", qtd: 1 }], ...produto });
  const [salvando, setSalvando] = useState(false);

  async function salvar() {
    if (!f.nome.trim()) return toast("Informe o nome do produto.", "erro");
    const componentes = f.componentes.filter((c) => c.insumo_id && num(c.qtd) > 0).map((c) => ({ insumo_id: c.insumo_id, qtd: num(c.qtd) }));
    setSalvando(true);
    try { await db.salvar("produtos", { ...f, nome: f.nome.trim(), mao_de_obra: num(f.mao_de_obra), componentes }); toast("Produto salvo."); onFechar(); }
    catch (e) { toast(e.message, "erro"); }
    finally { setSalvando(false); }
  }
  async function excluir() {
    if (!confirmar(`Excluir o produto "${f.nome}"?`)) return;
    try { await db.excluir("produtos", f.id); toast("Produto excluído."); onFechar(); }
    catch (e) { toast(e.message, "erro"); }
  }

  return html`
    <${Modal} titulo=${f.id ? "Editar produto" : "Novo produto"} onFechar=${onFechar} largo
      rodape=${html`
        ${f.id && html`<button class="btn perigo-texto" onClick=${excluir}><${Icone} n="lixo" s=${18} /> Excluir</button>`}
        <span class="espaco"></span>
        <button class="btn" onClick=${onFechar}>Cancelar</button>
        <button class="btn primario" onClick=${salvar} disabled=${salvando}>Salvar</button>`}>
      <div class="grade-form">
        <${Campo} rotulo="Nome do produto *"><input value=${f.nome} onChange=${(e) => setF({ ...f, nome: e.target.value })} placeholder="Ex.: Caixinha personalizada" autoFocus /><//>
        <${Campo} rotulo="Descrição"><input value=${f.descricao || ""} onChange=${(e) => setF({ ...f, descricao: e.target.value })} /><//>
      </div>
      <h4 class="secao-titulo">O que gasta para fazer 1 unidade</h4>
      <${EditorComponentes} componentes=${f.componentes} insumos=${insumos} onMudar=${(c) => setF({ ...f, componentes: c })} />
      <h4 class="secao-titulo">Mão de obra</h4>
      <div class="grade-form">
        <${Campo} rotulo="Mão de obra por unidade" dica="No orçamento é multiplicada pela quantidade e somada automaticamente.">
          <${InputMoeda} valor=${f.mao_de_obra} onMudar=${(v) => setF({ ...f, mao_de_obra: v })} />
        <//>
      </div>
      <div class="r-linha"><span>Materiais de 1 unidade (preços atuais)</span><span>${brl(custoProduto(f, insumos))}</span></div>
      <div class="r-linha"><span>Mão de obra de 1 unidade</span><span>${brl(num(f.mao_de_obra))}</span></div>
      <div class="total-linha"><span>Preço de 1 unidade</span><strong>${brl(custoProduto(f, insumos) + num(f.mao_de_obra))}</strong></div>
    <//>`;
}

export function Produtos({ dados }) {
  const [editando, setEditando] = useState(null);
  const nomeIns = (id) => dados.insumos.find((i) => i.id === id)?.nome || "item removido";
  return html`
    <${Cabecalho} titulo="Produtos" sub="Modelos prontos para agilizar o orçamento">
      <a class="btn" href="#/insumos"><${Icone} n="insumos" s=${18} /> Itens e preços</a>
      <button class="btn primario" onClick=${() => setEditando({})}><${Icone} n="mais" s=${18} /> Novo produto</button>
    <//>
    ${dados.produtos.length === 0
      ? html`<${Vazio} icone="produtos" titulo="Nenhum produto ainda" texto="Ex.: Caixinha = 2 folhas + 1 laminação. Depois é só informar a quantidade no orçamento." acao=${html`<button class="btn primario" onClick=${() => setEditando({})}>Criar produto</button>`} />`
      : html`
        <div class="cards">
          ${dados.produtos.map((p) => html`
            <button key=${p.id} class="card-produto" onClick=${() => setEditando(p)}>
              <div class="cp-topo"><strong>${p.nome}</strong><span class="cp-preco">${brl(custoProduto(p, dados.insumos) + num(p.mao_de_obra))}<small>/un</small></span></div>
              ${p.descricao && html`<p class="cp-desc">${p.descricao}</p>`}
              <ul>
                ${(p.componentes || []).map((c, i) => html`<li key=${i}>${nfmt(c.qtd)}× ${nomeIns(c.insumo_id)}</li>`)}
                <li class="cp-mo">Mão de obra: ${brl(num(p.mao_de_obra))}/un</li>
              </ul>
            </button>`)}
        </div>`}
    ${editando && html`<${FormProduto} produto=${editando} insumos=${dados.insumos} onFechar=${() => setEditando(null)} />`}`;
}
