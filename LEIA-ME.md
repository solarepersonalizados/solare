# Solare Personalizados — Sistema de orçamentos e vendas

Aplicativo web (abre no navegador e pode ser instalado no celular), multiempresa, com login.
Hospedagem: **GitHub Pages** · Banco de dados e login: **Supabase**.

> Enquanto o `config.js` estiver vazio, o sistema abre em **modo demonstração**
> (dados fictícios salvos só no navegador). Dá para testar tudo antes de configurar.

---

## O que já faz

- **Login** por usuário. O **admin** (você) só cria e gerencia contas: cria, bloqueia/libera, redefine senha, exclui.
  O admin **não vê** clientes, orçamentos nem vendas de ninguém (regras de segurança do banco).
- **Clientes**: cadastro com nome, telefone, e-mail, CPF/CNPJ, endereço e observações.
- **Itens e preços**: folha, laminação, impressão, encadernação... com valor por unidade.
- **Produtos**: modelos prontos (ex.: Caixinha = 2 folhas + 1 laminação).
- **Orçamentos**:
  1. escolhe o cliente;
  2. adiciona produtos e a quantidade → o sistema multiplica e soma os itens;
  3. digita a **mão de obra** (campo em branco a cada venda);
  4. escolhe o pagamento: **Pix/dinheiro** (valor normal) ou **cartão até 12x com +18%**;
  5. mostra o **sinal de 50%** para fabricação e o **restante na entrega**.
  Status: Orçamento → Aprovado → Entregue (ou Cancelado). Imprime/gera PDF para o cliente.
- **Relatórios mensais**: total de vendas e lucros (lucro = soma da mão de obra), detalhados por cliente
  e pedido, com impressão e exportação para planilha.
- **Configurações**: % do cartão, máximo de parcelas e % do sinal (pode mudar quando quiser).
- **Atualização automática**: o que for alterado aparece sozinho nos outros aparelhos abertos.

---

## Passo a passo para colocar no ar

### 1) Supabase — criar o banco
1. Crie a conta e um projeto novo em supabase.com (anote a senha do banco).
2. Menu **SQL Editor** → **New query** → cole todo o conteúdo de `supabase/schema.sql` → **Run**.
3. Menu **Authentication → Users → Add user → Create new user**: crie **o seu usuário admin**
   (marque “Auto Confirm User”).
4. Volte ao **SQL Editor** e rode (trocando o e-mail pelo seu):
   ```sql
   insert into public.profiles (id, nome, email, role)
   select id, 'Lucas', email, 'platform_admin' from auth.users
    where email = 'SEU-EMAIL-ADMIN@exemplo.com'
   on conflict (id) do update set role = 'platform_admin', tenant_id = null;
   ```

### 2) Supabase — função que cria as contas
1. Menu **Edge Functions → Deploy a new function → Via Editor**.
2. Nome da função: **`admin-contas`** (exatamente assim).
3. Apague o código de exemplo, cole o conteúdo de `supabase/functions/admin-contas/index.ts` → **Deploy**.

### 3) Ligar o site ao Supabase
1. Supabase → **Project Settings → API** (ou “API Keys”): copie a **Project URL** e a chave **anon / publishable**.
2. Abra `config.js` e cole nos dois campos.
   (Essa chave é pública mesmo — a segurança fica nas regras do banco. **Nunca** coloque a chave `service_role` no site.)

### 4) GitHub Pages
1. Crie um repositório (ex.: `solare`) — pode ser público.
2. **Add file → Upload files** → arraste **todo o conteúdo desta pasta** (index.html, config.js, css, js, vendor, assets...).
3. **Settings → Pages** → Source: *Deploy from a branch* → Branch **main** / **(root)** → Save.
4. Em 1–2 minutos o site fica em `https://SEU-USUARIO.github.io/solare/`.

### 5) Usar
- Entre com o seu e-mail de admin → **Nova conta** → informe empresa, nome, e-mail e senha inicial.
- Envie o e-mail e a senha para o usuário. Ele entra e já pode usar (e trocar a senha em Configurações).
- No celular: abra o site → menu do navegador → **Adicionar à tela inicial** (vira um app).

---

## Observação sobre privacidade
Dentro do sistema, o admin não consegue ver os dados das contas. Mas quem é dono do projeto no
painel do Supabase (Table Editor / SQL Editor) tem acesso técnico ao banco inteiro — isso vale para
qualquer sistema. Se quiser separação total, o projeto do Supabase pode ficar no nome da cliente.

## Estrutura dos arquivos
```
index.html               página principal
config.js                ← colar URL e chave do Supabase aqui
manifest.webmanifest     instalação como app
sw.js                    funcionamento offline básico
css/style.css            visual
js/app.js                navegação, login, tempo real
js/db.js                 conexão com Supabase (e modo demonstração)
js/util.js               cálculos do orçamento
js/pages/*.js            telas (início, clientes, itens, orçamentos, relatórios, configurações, admin)
vendor/                  React, htm e supabase-js (já inclusos, sem precisar instalar nada)
assets/                  logo e ícones
supabase/schema.sql      banco de dados + segurança
supabase/functions/...   função do admin para criar contas
```
