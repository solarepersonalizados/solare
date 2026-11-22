import { html, useState, useMemo, Cabecalho, Icone } from "../ui.js";
import { brl, mesAtual, nomeMes, dataBR, ehVenda, descricaoOrcamento, FORMAS, STATUS } from "../util.js";

const mover = (ym, d) => {
  const [y, m] = ym.split("-").map(Number);
  const x = new Date(y, m - 1 + d, 1);
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}`;
};

function exportarCSV(nome, cab, linhas) {
  const esc = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const csv = "﻿" + [cab, ...linhas].map((l) => l.map(esc).join(";")).join("\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  a.download = nome; a.click();
}
const dec = (n) => String((Number(n) || 0).toFixed(2)).replace(".", ",");

export function Relatorios({ dados, ir }) {
  const [mes, setMes] = useState(mesAtual());
  const [aba, setAba] = useState("vendas");
  const cli = (id) => dados.clientes.find((c) => c.id === id);

  const vendas = useMemo(() =>
    dados.orcamentos
      .filter((o) => ehVenda(o) && (o.data_venda || "").startsWith(mes))
      .sort((a, b) => String(a.data_venda).localeCompare(String(b.data_venda)) || a.numero - b.numero),
  [dados.orcamentos, mes]);

  const t = vendas.reduce((s, o) => ({
    itens: s.itens + Number(o.subtotal_itens || 0),
    mo: s.mo + Number(o.mao_de_obra || 0),
    final: s.final + Number(o.total_final || 0),
    acrescimo: s.acrescimo + (Number(o.total_final || 0) - Number(o.total || 0)),
  }), { itens: 0, mo: 0, final: 0, acrescimo: 0 });

  function csv() {
    if (aba === "vendas") {
      exportarCSV(`vendas-${mes}.csv`,
        ["Nº", "Data", "Cliente", "Telefone", "Descrição", "Pagamento", "Status", "Itens", "Mão de obra", "Acréscimo cartão", "Total cobrado"],
        vendas.map((o) => [o.numero, dataBR(o.data_venda), cli(o.cliente_id)?.nome || "", cli(o.cliente_id)?.telefone || "", descricaoOrcamento(o),
          FORMAS[o.forma_pagamento] + (o.forma_pagamento === "cartao" ? ` ${o.parcelas}x` : ""), STATUS[o.status].label,
          dec(o.subtotal_itens), dec(o.mao_de_obra), dec(o.total_final - o.total), dec(o.total_final)]));
    } else {
      exportarCSV(`lucros-${mes}.csv`, ["Nº", "Data", "Cliente", "Descrição", "Mão de obra (lucro)"],
        vendas.map((o) => [o.numero, dataBR(o.data_venda), cli(o.cliente_id)?.nome || "", descricaoOrcamento(o), dec(o.mao_de_obra)]));
    }
  }

  return html`
    <${Cabecalho} titulo="Relatórios" sub="Vendas aprovadas e entregues no mês">
      <button class="btn" onClick=${csv}>Exportar planilha</button>
      <button class="btn" onClick=${() => window.print()}><${Icone} n="imprimir" s=${18} /> Imprimir</button>
    <//>

    <div class="seletor-mes">
      <button class="btn-icone" onClick=${() => setMes(mover(mes, -1))} aria-label="Mês anterior"><${Icone} n="voltar" /></button>
      <strong>${nomeMes(mes)}</strong>
      <button class="btn-icone girar" onClick=${() => setMes(mover(mes, 1))} aria-label="Próximo mês"><${Icone} n="voltar" /></button>
      <input type="month" value=${mes} onChange=${(e) => e.target.value && setMes(e.target.value)} />
    </div>

    <div class="abas">
      <button class=${"aba " + (aba === "vendas" ? "ativa" : "")} onClick=${() => setAba("vendas")}>Total de vendas</button>
      <button class=${"aba " + (aba === "lucros" ? "ativa" : "")} onClick=${() => setAba("lucros")}>Lucros</button>
    </div>

    <h2 class="so-impressao titulo-imp">Solare Personalizados — ${aba === "vendas" ? "Relatório de vendas" : "Relatório de lucros"} · ${nomeMes(mes)}</h2>

    ${aba === "vendas" ? html`
      <div class="kpis">
        <div class="kpi destaque"><span>Total vendido</span><strong>${brl(t.final)}</strong><small>${vendas.length} venda(s)</small></div>
        <div class="kpi"><span>Itens / materiais</span><strong>${brl(t.itens)}</strong></div>
        <div class="kpi"><span>Mão de obra</span><strong>${brl(t.mo)}</strong></div>
        <div class="kpi"><span>Acréscimo cartão</span><strong>${brl(t.acrescimo)}</strong></div>
      </div>
      <div class="tabela-caixa">
        <table class="tabela">
          <thead><tr><th>Nº</th><th>Data</th><th>Cliente</th><th>Descrição</th><th>Pagamento</th><th class="dir">Itens</th><th class="dir">Mão de obra</th><th class="dir">Total</th></tr></thead>
          <tbody>
            ${vendas.map((o) => html`
              <tr key=${o.id} class="clicavel" onClick=${() => ir("orcamentos/" + o.id)}>
                <td>#${o.numero}</td><td>${dataBR(o.data_venda)}</td>
                <td><strong>${cli(o.cliente_id)?.nome || "—"}</strong>${cli(o.cliente_id)?.telefone && html`<br /><small>${cli(o.cliente_id).telefone}</small>`}</td>
                <td>${descricaoOrcamento(o)}</td>
                <td>${FORMAS[o.forma_pagamento]}${o.forma_pagamento === "cartao" ? ` ${o.parcelas}x` : ""}</td>
                <td class="dir">${brl(o.subtotal_itens)}</td><td class="dir">${brl(o.mao_de_obra)}</td><td class="dir"><strong>${brl(o.total_final)}</strong></td>
              </tr>`)}
            ${vendas.length === 0 && html`<tr><td colspan="8" class="nada">Nenhuma venda neste mês.</td></tr>`}
          </tbody>
          ${vendas.length > 0 && html`<tfoot><tr><td colspan="5">Total do mês</td><td class="dir">${brl(t.itens)}</td><td class="dir">${brl(t.mo)}</td><td class="dir">${brl(t.final)}</td></tr></tfoot>`}
        </table>
      </div>` : html`
      <div class="kpis">
        <div class="kpi destaque"><span>Lucro do mês</span><strong>${brl(t.mo)}</strong><small>soma da mão de obra de ${vendas.length} venda(s)</small></div>
      </div>
      <div class="tabela-caixa">
        <table class="tabela">
          <thead><tr><th>Nº</th><th>Data</th><th>Cliente</th><th>Descrição</th><th class="dir">Mão de obra</th></tr></thead>
          <tbody>
            ${vendas.map((o) => html`
              <tr key=${o.id} class="clicavel" onClick=${() => ir("orcamentos/" + o.id)}>
                <td>#${o.numero}</td><td>${dataBR(o.data_venda)}</td><td><strong>${cli(o.cliente_id)?.nome || "—"}</strong></td>
                <td>${descricaoOrcamento(o)}</td><td class="dir"><strong>${brl(o.mao_de_obra)}</strong></td>
              </tr>`)}
            ${vendas.length === 0 && html`<tr><td colspan="5" class="nada">Nenhuma venda neste mês.</td></tr>`}
          </tbody>
          ${vendas.length > 0 && html`<tfoot><tr><td colspan="4">Lucro total</td><td class="dir">${brl(t.mo)}</td></tr></tfoot>`}
        </table>
      </div>`}`;
}
