import { html, useState, useMemo, useEffect, Fragment, Campo, Cabecalho, Vazio, Icone, InputMoeda, Carregando, toast, confirmar } from "../ui.js";
import { db } from "../db.js";
import { brl, nfmt, num, uid, hojeISO, dataBR, STATUS, FORMAS, calcularOrcamento, custoUnidade, totalItem, moUnidade, moItem, precoUnidade, precoItem, descricaoOrcamento } from "../util.js";
import { EditorComponentes } from "./itens.js";
import { FormCliente } from "./clientes.js";

// =====================================================================
//  LISTA
// =====================================================================
export function Orcamentos({ dados, param, ir }) {
  return param
    ? html`<${EditorOrcamento} key=${param} dados=${dados} id=${param} ir=${ir} />`
    : html`<${ListaOrcamentos} dados=${dados} ir=${ir} />`;
}

function ListaOrcamentos({ dados, ir }) {
  const [filtro, setFiltro] = useState("todos");
  const [busca, setBusca] = useState("");
  const nomeCli = (id) => dados.clientes.find((c) => c.id === id)?.nome || "Sem cliente";

  const lista = dados.orcamentos.filter((o) => {
    if (filtro !== "todos" && o.status !== filtro) return false;
    const q = busca.toLowerCase().trim();
    return !q || `#${o.numero} ${nomeCli(o.cliente_id)} ${descricaoOrcamento(o)}`.toLowerCase().includes(q);
  });
  const contar = (s) => dados.orcamentos.filter((o) => s === "todos" || o.status === s).length;

  return html`
    <${Cabecalho} titulo="Orçamentos e vendas" sub="Do orçamento à entrega">
      <button class="btn primario" onClick=${() => ir("orcamentos/novo")}><${Icone} n="mais" s=${18} /> Novo orçamento</button>
    <//>
    <div class="abas">
      ${["todos", "orcamento", "aprovado", "entregue", "cancelado"].map((s) => html`
        <button key=${s} class=${"aba " + (filtro === s ? "ativa" : "")} onClick=${() => setFiltro(s)}>
          ${s === "todos" ? "Todos" : STATUS[s].label} <span class="cont">${contar(s)}</span>
        </button>`)}
    </div>
    ${dados.orcamentos.length > 0 && html`
      <div class="busca"><${Icone} n="busca" s=${18} /><input placeholder="Buscar por nº, cliente ou descrição..." value=${busca} onChange=${(e) => setBusca(e.target.value)} /></div>`}

    ${dados.orcamentos.length === 0
      ? html`<${Vazio} titulo="Nenhum orçamento ainda" texto="Monte o primeiro orçamento: escolha os produtos, a quantidade e o sistema calcula tudo."
          acao=${html`<button class="btn primario" onClick=${() => ir("orcamentos/novo")}>Criar orçamento</button>`} />`
      : html`
        <div class="lista">
          ${lista.map((o) => html`
            <button key=${o.id} class="linha" onClick=${() => ir("orcamentos/" + o.id)}>
              <div class="num">#${o.numero ?? "—"}</div>
              <div class="linha-info">
                <strong>${nomeCli(o.cliente_id)}</strong>
                <small>${descricaoOrcamento(o)}</small>
              </div>
              <div class="linha-valor">
                <strong>${brl(o.total_final)}</strong>
                <span class=${"etiqueta " + STATUS[o.status].cls}>${STATUS[o.status].label}</span>
              </div>
            </button>`)}
          ${lista.length === 0 && html`<p class="nada">Nada encontrado com esse filtro.</p>`}
        </div>`}`;
}

// =====================================================================
//  EDITOR
// =====================================================================
function novoOrcamento(cfg) {
  return {
    cliente_id: "", descricao: "", itens: [], extras: [], mao_de_obra: 0, forma_pagamento: "pix", parcelas: 1,
    taxa_cartao: cfg.taxa_cartao, sinal_percentual: cfg.sinal_percentual,
    sinal_pago: false, restante_pago: false, status: "orcamento", data_venda: null, data_entrega: "", observacoes: "",
  };
}

function itemDeProduto(p, insumos) {
  return {
    id: uid(), produto_id: p.id, nome: p.nome, quantidade: 1, mao_de_obra_un: num(p.mao_de_obra),
    componentes: (p.componentes || []).map((c) => {
      const i = insumos.find((x) => x.id === c.insumo_id);
      return { insumo_id: c.insumo_id, nome: i?.nome || "Item removido", unidade: i?.unidade || "un", valor_unitario: num(i?.valor_unitario), qtd: c.qtd };
    }),
  };
}

function EditorOrcamento({ dados, id, ir }) {
  const existente = id !== "novo" ? dados.orcamentos.find((o) => o.id === id) : null;
  if (id !== "novo" && !existente) {
    return dados.carregado
      ? html`<${Vazio} titulo="Orçamento não encontrado" acao=${html`<button class="btn" onClick=${() => ir("orcamentos")}>Voltar</button>`} />`
      : html`<${Carregando} />`;
  }
  return html`<${Editor} dados=${dados} inicial=${existente || novoOrcamento(dados.config)} ir=${ir} />`;
}

function Editor({ dados, inicial, ir }) {
  const [o, setO] = useState(() => {
    const x = JSON.parse(JSON.stringify(inicial));
    // converte orçamentos antigos: o total de mão de obra vira uma "tarefa extra"
    if (!Array.isArray(x.extras)) {
      const semMoItens = !(x.itens || []).some((i) => i.mao_de_obra_un != null);
      x.extras = semMoItens && num(x.mao_de_obra) > 0 ? [{ id: uid(), descricao: "Mão de obra", valor: num(x.mao_de_obra) }] : [];
    }
    x.itens = (x.itens || []).map((i) => ({ ...i, mao_de_obra_un: i.mao_de_obra_un ?? 0 }));
    return x;
  });
  const [salvando, setSalvando] = useState(false);
  const [novoCliente, setNovoCliente] = useState(false);
  const [alterado, setAlterado] = useState(false);
  const c = useMemo(() => calcularOrcamento(o, dados.config), [o, dados.config]);
  const mudar = (patch) => { setO((x) => ({ ...x, ...patch })); setAlterado(true); };
  const cliente = dados.clientes.find((x) => x.id === o.cliente_id);

  // área de impressão
  useEffect(() => { document.body.classList.add("tem-impressao"); return () => document.body.classList.remove("tem-impressao"); }, []);

  const mudarItem = (idx, patch) => mudar({ itens: o.itens.map((it, i) => (i === idx ? { ...it, ...patch } : it)) });
  const removerItem = (idx) => mudar({ itens: o.itens.filter((_, i) => i !== idx) });
  const adicionarProduto = (pid) => {
    if (!pid) return;
    if (pid === "avulso") return mudar({ itens: [...o.itens, { id: uid(), produto_id: null, nome: "Item avulso", quantidade: 1, mao_de_obra_un: 0, componentes: [{ insumo_id: "", qtd: 1, valor_unitario: 0 }] }] });
    const p = dados.produtos.find((x) => x.id === pid);
    if (p) mudar({ itens: [...o.itens, itemDeProduto(p, dados.insumos)] });
  };

  async function salvar(patch = {}, msg = "Orçamento salvo.") {
    const final = { ...o, ...patch };
    if (!final.itens.length) return toast("Adicione pelo menos um item.", "erro");
    const calc = calcularOrcamento(final, dados.config);
    const registro = {
      ...final,
      cliente_id: final.cliente_id || null,
      data_entrega: final.data_entrega || null,
      extras: (final.extras || []).filter((e) => (e.descricao || "").trim() || num(e.valor)).map((e) => ({ ...e, descricao: (e.descricao || "").trim() || "Tarefa extra", valor: num(e.valor) })),
      itens: final.itens.map((it) => ({ ...it, quantidade: num(it.quantidade), mao_de_obra_un: num(it.mao_de_obra_un), componentes: it.componentes.filter((x) => x.insumo_id).map((x) => ({ ...x, qtd: num(x.qtd), valor_unitario: num(x.valor_unitario) })) })),
      subtotal_itens: calc.subtotal_itens, mao_de_obra: calc.mao_de_obra, total: calc.total,
      parcelas: calc.parcelas, taxa_cartao: calc.taxa, sinal_percentual: calc.sinalPct,
      total_final: calc.total_final, sinal_valor: calc.sinal_valor,
    };
    setSalvando(true);
    try {
      const salvo = await db.salvar("orcamentos", registro);
      setO((x) => ({ ...x, ...patch, id: salvo.id, numero: salvo.numero }));
      setAlterado(false);
      dados.aplicar("orcamentos", salvo);
      toast(msg);
      if (!o.id) ir("orcamentos/" + salvo.id, true);
    } catch (e) { toast(e.message, "erro"); }
    finally { setSalvando(false); }
  }

  function aprovar() {
    if (c.mao_de_obra <= 0 && !confirmar("Este orçamento está sem mão de obra (R$ 0,00). Aprovar mesmo assim?")) return;
    salvar({ status: "aprovado", data_venda: o.data_venda || hojeISO() }, "Venda aprovada!");
  }
  const entregar = () => salvar({ status: "entregue", restante_pago: true, data_venda: o.data_venda || hojeISO() }, "Marcado como entregue.");
  const cancelar = () => confirmar("Cancelar este orçamento/venda? Ele sai dos relatórios.") && salvar({ status: "cancelado" }, "Cancelado.");
  const reabrir = () => salvar({ status: "orcamento" }, "Voltou para orçamento.");
  async function excluir() {
    if (!confirmar(`Excluir o orçamento #${o.numero}? Isso não pode ser desfeito.`)) return;
    try { await db.excluir("orcamentos", o.id); toast("Orçamento excluído."); ir("orcamentos"); }
    catch (e) { toast(e.message, "erro"); }
  }
  const voltar = () => (!alterado || confirmar("Sair sem salvar as alterações?")) && ir("orcamentos");

  const ehVendaAtual = o.status === "aprovado" || o.status === "entregue";

  return html`
    <div class="editor-topo">
      <button class="btn-icone" onClick=${voltar} aria-label="Voltar"><${Icone} n="voltar" /></button>
      <div>
        <h1>${o.id ? html`Orçamento <span class="num-titulo">#${o.numero}</span>` : "Novo orçamento"}</h1>
        <span class=${"etiqueta " + STATUS[o.status].cls}>${STATUS[o.status].label}</span>
        ${o.data_venda && html`<span class="sub"> · venda em ${dataBR(o.data_venda)}</span>`}
      </div>
      <span class="espaco"></span>
      ${o.id && html`<button class="btn" onClick=${() => window.print()}><${Icone} n="imprimir" s=${18} /> <span class="so-desk">Imprimir / PDF</span></button>`}
    </div>

    <div class="editor">
      <div class="editor-principal">

        <!-- 1. CLIENTE -->
        <section class="bloco">
          <h3><span class="passo">1</span> Cliente</h3>
          <div class="grade-form">
            <${Campo} rotulo="Cliente" cls="col-2">
              <div class="com-botao">
                <select value=${o.cliente_id || ""} onChange=${(e) => mudar({ cliente_id: e.target.value })}>
                  <option value="">Selecione o cliente...</option>
                  ${dados.clientes.map((c) => html`<option key=${c.id} value=${c.id}>${c.nome}</option>`)}
                </select>
                <button class="btn" onClick=${() => setNovoCliente(true)}><${Icone} n="mais" s=${16} /> Novo</button>
              </div>
            <//>
            <${Campo} rotulo="Descrição do pedido" dica="Aparece nos relatórios"><input value=${o.descricao || ""} onChange=${(e) => mudar({ descricao: e.target.value })} placeholder="Ex.: Lembrancinhas aniversário" /><//>
            <${Campo} rotulo="Previsão de entrega"><input type="date" value=${o.data_entrega || ""} onChange=${(e) => mudar({ data_entrega: e.target.value })} /><//>
          </div>
        </section>

        <!-- 2. ITENS -->
        <section class="bloco">
          <h3><span class="passo">2</span> Itens do pedido</h3>
          ${o.itens.length === 0 && html`<p class="nada">Escolha um produto abaixo para começar.</p>`}
          ${o.itens.map((it, idx) => html`
            <div class="item-orc" key=${it.id}>
              <div class="item-topo">
                <input class="item-nome" value=${it.nome} onChange=${(e) => mudarItem(idx, { nome: e.target.value })} />
                <div class="item-qtd">
                  <span>Quantidade</span>
                  <input type="number" min="0" step="any" value=${it.quantidade} onChange=${(e) => mudarItem(idx, { quantidade: e.target.value })} />
                </div>
                <button class="btn-icone" title="Remover item" onClick=${() => removerItem(idx)}><${Icone} n="lixo" s=${18} /></button>
              </div>
              <details class="item-comp" open=${!it.produto_id}>
                <summary>Composição de 1 unidade · ${brl(custoUnidade(it))}</summary>
                <${EditorComponentes} comPreco componentes=${it.componentes} insumos=${dados.insumos} onMudar=${(comp) => mudarItem(idx, { componentes: comp })} />
              </details>
              <div class="item-mo">
                <span>Mão de obra por unidade</span>
                <${InputMoeda} valor=${it.mao_de_obra_un} onMudar=${(v) => mudarItem(idx, { mao_de_obra_un: v })} />
              </div>
              <div class="item-conta">
                (${brl(custoUnidade(it))} materiais + ${brl(moUnidade(it))} mão de obra) × ${nfmt(num(it.quantidade))} = <strong>${brl(precoItem(it))}</strong>
              </div>
            </div>`)}
          <div class="add-item">
            <select value="" onChange=${(e) => adicionarProduto(e.target.value)}>
              <option value="">+ Adicionar produto...</option>
              ${dados.produtos.map((p) => html`<option key=${p.id} value=${p.id}>${p.nome}</option>`)}
              <option value="avulso">Item avulso (montar na hora)</option>
            </select>
          </div>
        </section>

        <!-- 3. MÃO DE OBRA -->
        <section class="bloco">
          <h3><span class="passo">3</span> Mão de obra e tarefas extras</h3>
          <div class="r-linha"><span>Mão de obra dos produtos (automático)</span><strong>${brl(c.mo_itens)}</strong></div>
          <h4 class="secao-titulo">Tarefas extras</h4>
          <div class="extras">
            ${(o.extras || []).map((e, idx) => html`
              <div class="extra-linha" key=${e.id || idx}>
                <input placeholder="Ex.: Arte personalizada, urgência, entrega..." value=${e.descricao || ""}
                  onChange=${(ev) => mudar({ extras: o.extras.map((x, i) => (i === idx ? { ...x, descricao: ev.target.value } : x)) })} />
                <${InputMoeda} valor=${e.valor} onMudar=${(v) => mudar({ extras: o.extras.map((x, i) => (i === idx ? { ...x, valor: v } : x)) })} />
                <button class="btn-icone" title="Remover" onClick=${() => mudar({ extras: o.extras.filter((_, i) => i !== idx) })}><${Icone} n="lixo" s=${18} /></button>
              </div>`)}
            <button class="btn pequeno" onClick=${() => mudar({ extras: [...(o.extras || []), { id: uid(), descricao: "", valor: "" }] })}><${Icone} n="mais" s=${16} /> Adicionar tarefa extra</button>
          </div>
          <div class="total-linha"><span>Total de mão de obra (seu lucro)</span><strong>${brl(c.mao_de_obra)}</strong></div>
        </section>

        <!-- 4. PAGAMENTO -->
        <section class="bloco">
          <h3><span class="passo">4</span> Forma de pagamento</h3>
          <div class="opcoes-pgto">
            ${["pix", "dinheiro", "cartao"].map((f) => html`
              <button key=${f} class=${"opcao " + (o.forma_pagamento === f ? "ativa" : "")} onClick=${() => mudar({ forma_pagamento: f, parcelas: f === "cartao" ? o.parcelas || 1 : 1 })}>
                <strong>${FORMAS[f]}</strong>
                <span>${f === "cartao" ? `${brl(c.total_cartao)} (+${nfmt(c.taxa)}%)` : brl(c.total)}</span>
              </button>`)}
          </div>
          ${o.forma_pagamento === "cartao" && html`
            <div class="grade-form" style=${{ marginTop: "14px" }}>
              <${Campo} rotulo="Parcelas">
                <select value=${c.parcelas} onChange=${(e) => mudar({ parcelas: parseInt(e.target.value) })}>
                  ${Array.from({ length: c.maxParc }, (_, i) => i + 1).map((n) => html`<option key=${n} value=${n}>${n}x de ${brl(c.total_cartao / n)}</option>`)}
                </select>
              <//>
            </div>`}
        </section>

        <section class="bloco">
          <${Campo} rotulo="Observações"><textarea rows="2" value=${o.observacoes || ""} onChange=${(e) => mudar({ observacoes: e.target.value })}></textarea><//>
        </section>
      </div>

      <!-- RESUMO -->
      <aside class="resumo">
        <h3>Resumo</h3>
        <div class="r-linha"><span>Itens</span><span>${brl(c.subtotal_itens)}</span></div>
        <div class="r-linha"><span>Mão de obra</span><span>${brl(c.mao_de_obra)}</span></div>
        <div class="r-linha forte"><span>Total à vista</span><span>${brl(c.total)}</span></div>
        ${o.forma_pagamento === "cartao" && html`
          <div class="r-linha"><span>Acréscimo cartão (${nfmt(c.taxa)}%)</span><span>${brl(c.total_cartao - c.total)}</span></div>`}
        <div class="r-total">
          <span>Valor final · ${FORMAS[o.forma_pagamento]}</span>
          <strong>${brl(c.total_final)}</strong>
          ${o.forma_pagamento === "cartao" && html`<small>${c.parcelas}x de ${brl(c.valor_parcela)}</small>`}
        </div>
        <div class="r-sinal">
          <div class="r-linha"><span>Sinal ${nfmt(c.sinalPct)}% (fabricação)</span><strong>${brl(c.sinal_valor)}</strong></div>
          <div class="r-linha"><span>Restante na entrega</span><strong>${brl(c.restante)}</strong></div>
          ${ehVendaAtual && html`
            <label class="check"><input type="checkbox" checked=${o.sinal_pago} onChange=${(e) => mudar({ sinal_pago: e.target.checked })} /><span>Sinal recebido</span></label>
            <label class="check"><input type="checkbox" checked=${o.restante_pago} onChange=${(e) => mudar({ restante_pago: e.target.checked })} /><span>Restante recebido</span></label>`}
        </div>

        <div class="r-acoes">
          <button class="btn primario largo" onClick=${() => salvar()} disabled=${salvando}>${salvando ? "Salvando..." : "Salvar"}</button>
          ${o.status === "orcamento" && html`<button class="btn sucesso largo" onClick=${aprovar} disabled=${salvando}><${Icone} n="check" s=${18} /> Aprovar venda</button>`}
          ${o.status === "aprovado" && html`<button class="btn sucesso largo" onClick=${entregar} disabled=${salvando}><${Icone} n="check" s=${18} /> Marcar como entregue</button>`}
          ${o.id && o.status !== "cancelado" && html`<button class="btn perigo-texto largo" onClick=${cancelar}>Cancelar ${o.status === "orcamento" ? "orçamento" : "venda"}</button>`}
          ${o.id && (o.status === "cancelado" || o.status === "aprovado") && html`<button class="btn largo" onClick=${reabrir}>Voltar para orçamento</button>`}
          ${o.id && html`<button class="btn perigo-texto largo" onClick=${excluir}><${Icone} n="lixo" s=${16} /> Excluir</button>`}
        </div>
      </aside>
    </div>

    ${novoCliente && html`<${FormCliente} cliente=${{}} onFechar=${() => setNovoCliente(false)} onSalvo=${(cl) => mudar({ cliente_id: cl.id })} />`}

    <${ImpressaoOrcamento} o=${o} c=${c} cliente=${cliente} />`;
}

// =====================================================================
//  IMPRESSÃO (folha para o cliente)
// =====================================================================
function ImpressaoOrcamento({ o, c, cliente }) {
  const cfgParcelas = c.maxParc;
  return ReactDOM.createPortal(html`
    <div class="area-impressao">
      <div class="imp-topo">
        <img src="assets/logo.png" alt="Solare Personalizados" />
        <div class="imp-info">
          <h2>${o.status === "orcamento" ? "Orçamento" : "Pedido"} nº ${o.numero ?? "—"}</h2>
          <p>Data: ${dataBR(o.data_venda || o.created_at || hojeISO())}</p>
          ${o.data_entrega && html`<p>Previsão de entrega: ${dataBR(o.data_entrega)}</p>`}
        </div>
      </div>
      <div class="imp-cliente">
        <strong>Cliente:</strong> ${cliente?.nome || "—"}
        ${cliente?.telefone && html` · ${cliente.telefone}`}
        ${o.descricao && html`<br /><strong>Pedido:</strong> ${o.descricao}`}
      </div>
      <table class="imp-tabela">
        <thead><tr><th>Item</th><th class="dir">Qtd</th><th class="dir">Valor un.</th><th class="dir">Total</th></tr></thead>
        <tbody>
          ${o.itens.map((it) => html`<tr key=${it.id}><td>${it.nome}</td><td class="dir">${nfmt(num(it.quantidade))}</td><td class="dir">${brl(precoUnidade(it))}</td><td class="dir">${brl(precoItem(it))}</td></tr>`)}
          ${(o.extras || []).filter((e) => num(e.valor)).map((e, i) => html`<tr key=${"x" + i}><td>${e.descricao || "Tarefa extra"}</td><td class="dir">1</td><td class="dir">${brl(e.valor)}</td><td class="dir">${brl(e.valor)}</td></tr>`)}
        </tbody>
      </table>
      <div class="imp-totais">
        <div><span>Pix ou dinheiro</span><strong>${brl(c.total)}</strong></div>
        <div><span>Cartão de crédito (até ${cfgParcelas}x)</span><strong>${brl(c.total_cartao)}</strong></div>
        ${o.forma_pagamento === "cartao" && html`<div class="imp-esc"><span>Forma escolhida</span><strong>${c.parcelas}x de ${brl(c.valor_parcela)} no cartão</strong></div>`}
        ${o.forma_pagamento !== "cartao" && o.status !== "orcamento" && html`<div class="imp-esc"><span>Forma escolhida</span><strong>${FORMAS[o.forma_pagamento]}</strong></div>`}
      </div>
      <div class="imp-condicoes">
        <p><strong>Condições:</strong> sinal de ${nfmt(c.sinalPct)}% (${brl(c.sinal_valor)}) para iniciar a fabricação; restante (${brl(c.restante)}) no ato da entrega.</p>
        ${o.observacoes && html`<p><strong>Observações:</strong> ${o.observacoes}</p>`}
      </div>
      <p class="imp-rodape">Solare Personalizados · Obrigada pela preferência ♡</p>
    </div>`, document.body);
}
