// Utilidades: formatação e cálculos do orçamento

export const num = (v) => {
  if (v === null || v === undefined || v === "") return 0;
  const n = typeof v === "number" ? v : parseFloat(String(v).replace(/\./g, "").replace(",", "."));
  return isNaN(n) ? 0 : n;
};
// aceita "1,50" ou "1.50"
export const parseValor = (v) => {
  if (typeof v === "number") return v;
  const s = String(v ?? "").trim();
  if (!s) return 0;
  const n = s.includes(",") ? parseFloat(s.replace(/\./g, "").replace(",", ".")) : parseFloat(s);
  return isNaN(n) ? 0 : n;
};
export const r2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;

const fmtBRL = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
export const brl = (n) => fmtBRL.format(Number(n) || 0);
export const nfmt = (n) => new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 2 }).format(Number(n) || 0);

export const hojeISO = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
export const mesAtual = () => hojeISO().slice(0, 7);
export const dataBR = (iso) => {
  if (!iso) return "—";
  const [y, m, d] = String(iso).slice(0, 10).split("-");
  return `${d}/${m}/${y}`;
};
export const nomeMes = (ym) => {
  const [y, m] = ym.split("-").map(Number);
  const s = new Date(y, m - 1, 1).toLocaleDateString("pt-BR", { month: "long", year: "numeric" });
  return s.charAt(0).toUpperCase() + s.slice(1);
};

export const uid = () =>
  (crypto.randomUUID ? crypto.randomUUID() : "id-" + Math.random().toString(36).slice(2) + Date.now().toString(36));

export const STATUS = {
  orcamento: { label: "Orçamento", cls: "st-orc" },
  aprovado: { label: "Aprovado", cls: "st-apr" },
  entregue: { label: "Entregue", cls: "st-ent" },
  cancelado: { label: "Cancelado", cls: "st-can" },
};
export const FORMAS = { pix: "Pix", dinheiro: "Dinheiro", cartao: "Cartão de crédito" };
export const ehVenda = (o) => o.status === "aprovado" || o.status === "entregue";

// ---------------- CÁLCULOS ----------------
// item = { nome, quantidade, componentes: [{ insumo_id, nome, unidade, valor_unitario, qtd }] }
export const custoUnidade = (item) =>
  r2((item.componentes || []).reduce((s, c) => s + num(c.qtd) * num(c.valor_unitario), 0));

export const totalItem = (item) => r2(custoUnidade(item) * num(item.quantidade));          // só materiais
export const moUnidade = (item) => r2(num(item.mao_de_obra_un));                              // mão de obra por unidade
export const moItem = (item) => r2(moUnidade(item) * num(item.quantidade));
export const precoUnidade = (item) => r2(custoUnidade(item) + moUnidade(item));               // materiais + mão de obra
export const precoItem = (item) => r2(totalItem(item) + moItem(item));
export const totalExtras = (o) => r2((Array.isArray(o.extras) ? o.extras : []).reduce((s, e) => s + num(e.valor), 0));
// orçamentos antigos (antes da mão de obra por produto) guardavam só o total
export const ehLegado = (o) => !Array.isArray(o.extras) && !(o.itens || []).some((i) => i.mao_de_obra_un != null);

export function calcularOrcamento(o, cfg) {
  const taxa = num(o.taxa_cartao ?? cfg.taxa_cartao);
  const sinalPct = num(o.sinal_percentual ?? cfg.sinal_percentual);
  const maxParc = num(cfg.max_parcelas) || 12;

  const subtotal_itens = r2((o.itens || []).reduce((s, it) => s + totalItem(it), 0));
  const mo_itens = r2((o.itens || []).reduce((s, it) => s + moItem(it), 0));
  const extras = totalExtras(o);
  const mao_de_obra = ehLegado(o) ? r2(num(o.mao_de_obra)) : r2(mo_itens + extras);
  const total = r2(subtotal_itens + mao_de_obra);
  const total_cartao = r2(total * (1 + taxa / 100));

  const cartao = o.forma_pagamento === "cartao";
  const parcelas = cartao ? Math.min(Math.max(parseInt(o.parcelas) || 1, 1), maxParc) : 1;
  const total_final = cartao ? total_cartao : total;
  const valor_parcela = r2(total_final / parcelas);
  const sinal_valor = r2((total_final * sinalPct) / 100);
  const restante = r2(total_final - sinal_valor);

  return {
    subtotal_itens, mo_itens, extras, mao_de_obra, total, total_cartao, total_final,
    parcelas, valor_parcela, sinal_valor, restante, taxa, sinalPct, maxParc,
  };
}

export const descricaoOrcamento = (o) =>
  o.descricao?.trim() ||
  (o.itens || []).map((i) => `${nfmt(i.quantidade)}× ${i.nome}`).join(", ") ||
  "—";
