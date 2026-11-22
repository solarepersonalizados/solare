import { html, useState, Cabecalho, Campo, toast } from "../ui.js";
import { db, MODO_DEMO } from "../db.js";
import { num, brl } from "../util.js";

export function Configuracoes({ dados, perfil }) {
  const [f, setF] = useState({ ...dados.config });
  const [senha, setSenha] = useState({ nova: "", conf: "" });
  const [salvando, setSalvando] = useState(false);

  async function salvar() {
    const cfg = { taxa_cartao: num(f.taxa_cartao), max_parcelas: Math.max(1, parseInt(f.max_parcelas) || 1), sinal_percentual: num(f.sinal_percentual) };
    if (cfg.sinal_percentual < 0 || cfg.sinal_percentual > 100) return toast("O sinal deve ficar entre 0% e 100%.", "erro");
    setSalvando(true);
    try { await db.salvarConfig(cfg); toast("Configurações salvas."); }
    catch (e) { toast(e.message, "erro"); }
    finally { setSalvando(false); }
  }
  async function trocarSenha() {
    if (senha.nova.length < 6) return toast("A senha precisa ter pelo menos 6 caracteres.", "erro");
    if (senha.nova !== senha.conf) return toast("As senhas não conferem.", "erro");
    try { await db.alterarSenha(senha.nova); setSenha({ nova: "", conf: "" }); toast("Senha alterada."); }
    catch (e) { toast(e.message, "erro"); }
  }

  const exemplo = 100;
  return html`
    <${Cabecalho} titulo="Configurações" sub=${perfil?.empresa?.nome || ""} />

    <section class="bloco">
      <h3>Pagamento</h3>
      <div class="grade-form tres">
        <${Campo} rotulo="Acréscimo no cartão (%)"><input type="number" step="0.01" min="0" value=${f.taxa_cartao} onChange=${(e) => setF({ ...f, taxa_cartao: e.target.value })} /><//>
        <${Campo} rotulo="Máximo de parcelas"><input type="number" min="1" max="24" value=${f.max_parcelas} onChange=${(e) => setF({ ...f, max_parcelas: e.target.value })} /><//>
        <${Campo} rotulo="Sinal para fabricação (%)"><input type="number" step="1" min="0" max="100" value=${f.sinal_percentual} onChange=${(e) => setF({ ...f, sinal_percentual: e.target.value })} /><//>
      </div>
      <p class="dica-bloco">Exemplo: um pedido de ${brl(exemplo)} fica ${brl(exemplo * (1 + num(f.taxa_cartao) / 100))} no cartão (até ${f.max_parcelas}x), com sinal de ${brl(exemplo * num(f.sinal_percentual) / 100)} no Pix. Mudanças valem para novos orçamentos.</p>
      <button class="btn primario" onClick=${salvar} disabled=${salvando}>Salvar</button>
    </section>

    <section class="bloco">
      <h3>Minha conta</h3>
      <p class="dica-bloco">${perfil?.nome} · ${perfil?.email}</p>
      <div class="grade-form">
        <${Campo} rotulo="Nova senha"><input type="password" value=${senha.nova} onChange=${(e) => setSenha({ ...senha, nova: e.target.value })} autocomplete="new-password" /><//>
        <${Campo} rotulo="Confirmar nova senha"><input type="password" value=${senha.conf} onChange=${(e) => setSenha({ ...senha, conf: e.target.value })} autocomplete="new-password" /><//>
      </div>
      <button class="btn" onClick=${trocarSenha}>Alterar senha</button>
    </section>

    ${MODO_DEMO && html`
      <section class="bloco">
        <h3>Demonstração</h3>
        <p class="dica-bloco">Apaga as alterações feitas no modo demonstração e volta aos dados de exemplo.</p>
        <button class="btn perigo-texto" onClick=${() => confirm("Restaurar os dados de exemplo?") && db.resetarDemo()}>Restaurar dados de exemplo</button>
      </section>`}`;
}
