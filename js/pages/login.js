import { html, useState } from "../ui.js";
import { db, MODO_DEMO } from "../db.js";

export function Login() {
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [erro, setErro] = useState("");
  const [carregando, setCarregando] = useState(false);

  async function enviar(e) {
    e.preventDefault();
    setErro(""); setCarregando(true);
    try { await db.entrar(email, senha); }
    catch (err) { setErro(err.message); }
    finally { setCarregando(false); }
  }

  return html`
    <div class="login-pagina">
      <div class="login-cartao">
        <img src="assets/logo.png" alt="Solare Personalizados" class="login-logo" />
        <form onSubmit=${enviar} class="login-form">
          <label class="campo">
            <span class="rotulo">E-mail</span>
            <input type="email" autocomplete="username" value=${email} onChange=${(e) => setEmail(e.target.value)} required />
          </label>
          <label class="campo">
            <span class="rotulo">Senha</span>
            <input type="password" autocomplete="current-password" value=${senha} onChange=${(e) => setSenha(e.target.value)} required />
          </label>
          ${erro && html`<div class="alerta erro">${erro}</div>`}
          <button class="btn primario largo" disabled=${carregando}>${carregando ? "Entrando..." : "Entrar"}</button>
        </form>

        ${MODO_DEMO && html`
          <div class="demo-caixa">
            <p><strong>Modo demonstração</strong> — o Supabase ainda não foi configurado. Os dados ficam só neste navegador.</p>
            <div class="demo-botoes">
              <button class="btn" onClick=${() => db.entrarDemo("owner")}>Entrar como usuário</button>
              <button class="btn" onClick=${() => db.entrarDemo("admin")}>Entrar como admin</button>
            </div>
          </div>`}
      </div>
      <p class="login-rodape">Sistema de orçamentos e vendas</p>
    </div>`;
}
