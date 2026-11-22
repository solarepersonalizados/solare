import { html, useMemo, Icone } from "../ui.js";
import { brl, mesAtual, nomeMes, dataBR, ehVenda, descricaoOrcamento, STATUS, r2 } from "../util.js";

export function aReceber(o) {
  if (!ehVenda(o)) return 0;
  const sinal = Number(o.sinal_valor) || 0;
  const restante = (Number(o.total_final) || 0) - sinal;
  return r2((o.sinal_pago ? 0 : sinal) + (o.restante_pago ? 0 : restante));
}

export function Inicio({ dados, ir, perfil }) {
  const mes = mesAtual();
  const nomeCli = (id) => dados.clientes.find((c) => c.id === id)?.nome || "Sem cliente";

  const r = useMemo(() => {
    const vendasMes = dados.orcamentos.filter((o) => ehVenda(o) && (o.data_venda || "").startsWith(mes));
    const abertos = dados.orcamentos.filter((o) => o.status === "orcamento");
    return {
      vendas: vendasMes.reduce((s, o) => s + Number(o.total_final || 0), 0),
      lucro: vendasMes.reduce((s, o) => s + Number(o.mao_de_obra || 0), 0),
      qtd: vendasMes.length,
      abertos: abertos.length,
      abertosValor: abertos.reduce((s, o) => s + Number(o.total || 0), 0),
      receber: dados.orcamentos.reduce((s, o) => s + aReceber(o), 0),
      producao: dados.orcamentos
        .filter((o) => o.status === "aprovado")
        .sort((a, b) => String(a.data_entrega || "9999").localeCompare(String(b.data_entrega || "9999"))),
    };
  }, [dados.orcamentos]);

  const primeiroNome = (perfil?.nome || "").split(" ")[0];

  return html`
    <div class="boas-vindas">
      <div>
        <p class="sub">${nomeMes(mes)}</p>
        <h1>Olá${primeiroNome ? ", " + primeiroNome : ""}</h1>
      </div>
      <button class="btn primario" onClick=${() => ir("orcamentos/novo")}><${Icone} n="mais" s=${18} /> Novo orçamento</button>
    </div>

    <div class="kpis">
      <div class="kpi destaque"><span>Vendas no mês</span><strong>${brl(r.vendas)}</strong><small>${r.qtd} venda(s)</small></div>
      <div class="kpi"><span>Lucro no mês</span><strong>${brl(r.lucro)}</strong><small>soma da mão de obra</small></div>
      <div class="kpi"><span>A receber</span><strong>${brl(r.receber)}</strong><small>sinais e restantes pendentes</small></div>
      <div class="kpi"><span>Orçamentos em aberto</span><strong>${r.abertos}</strong><small>${brl(r.abertosValor)}</small></div>
    </div>

    <section class="bloco">
      <div class="bloco-topo"><h3>Em produção</h3><button class="link" onClick=${() => ir("orcamentos")}>Ver todos</button></div>
      ${r.producao.length === 0
        ? html`<p class="nada">Nenhum pedido aprovado aguardando entrega.</p>`
        : html`<div class="lista compacta">
            ${r.producao.slice(0, 8).map((o) => html`
              <button key=${o.id} class="linha" onClick=${() => ir("orcamentos/" + o.id)}>
                <div class="num">#${o.numero}</div>
                <div class="linha-info"><strong>${nomeCli(o.cliente_id)}</strong><small>${descricaoOrcamento(o)}</small></div>
                <div class="linha-valor">
                  <small>Entrega</small><strong>${dataBR(o.data_entrega)}</strong>
                  ${!o.sinal_pago && html`<span class="etiqueta st-orc">sinal pendente</span>`}
                </div>
              </button>`)}
          </div>`}
    </section>

    <section class="bloco">
      <div class="bloco-topo"><h3>Últimos orçamentos</h3></div>
      ${dados.orcamentos.length === 0
        ? html`<p class="nada">Ainda não há orçamentos.</p>`
        : html`<div class="lista compacta">
            ${dados.orcamentos.slice(0, 5).map((o) => html`
              <button key=${o.id} class="linha" onClick=${() => ir("orcamentos/" + o.id)}>
                <div class="num">#${o.numero}</div>
                <div class="linha-info"><strong>${nomeCli(o.cliente_id)}</strong><small>${descricaoOrcamento(o)}</small></div>
                <div class="linha-valor"><strong>${brl(o.total_final)}</strong><span class=${"etiqueta " + STATUS[o.status].cls}>${STATUS[o.status].label}</span></div>
              </button>`)}
          </div>`}
    </section>`;
}
