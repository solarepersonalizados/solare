// =====================================================================
//  Edge Function: admin-contas
//  Usada SOMENTE pelo admin da plataforma para criar / gerenciar contas.
//  Precisa da chave de serviço (service role), que fica só no servidor
//  do Supabase — nunca no site.
//
//  Ações:
//   • criar          { empresa, nome, email, senha }
//   • redefinir_senha { user_id, senha }
//   • excluir        { tenant_id }   (apaga a empresa, seus usuários e dados)
// =====================================================================
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });

  try {
    const url = Deno.env.get("SUPABASE_URL")!;
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const admin = createClient(url, serviceKey, { auth: { persistSession: false } });

    // 1) confere quem está chamando
    const token = (req.headers.get("Authorization") ?? "").replace("Bearer ", "");
    const { data: { user } } = await admin.auth.getUser(token);
    if (!user) return json({ error: "Sessão inválida. Entre novamente." }, 401);

    const { data: perfil } = await admin.from("profiles").select("role").eq("id", user.id).single();
    if (perfil?.role !== "platform_admin") return json({ error: "Acesso negado." }, 403);

    const body = await req.json();

    // 2) executa a ação
    if (body.action === "criar") {
      const { empresa, nome, email, senha } = body;
      if (!empresa || !email || !senha) return json({ error: "Preencha empresa, e-mail e senha." }, 400);
      if (String(senha).length < 6) return json({ error: "A senha precisa ter pelo menos 6 caracteres." }, 400);

      const { data: tenant, error: e1 } = await admin.from("tenants").insert({ nome: empresa }).select().single();
      if (e1) throw e1;

      const { data: novo, error: e2 } = await admin.auth.admin.createUser({
        email, password: senha, email_confirm: true, user_metadata: { nome },
      });
      if (e2) {
        await admin.from("tenants").delete().eq("id", tenant.id);
        throw e2;
      }

      const { error: e3 } = await admin.from("profiles").insert({
        id: novo.user.id, tenant_id: tenant.id, nome: nome || empresa, email, role: "owner",
      });
      if (e3) throw e3;

      return json({ ok: true, tenant_id: tenant.id });
    }

    if (body.action === "redefinir_senha") {
      const { user_id, senha } = body;
      if (!user_id || !senha || String(senha).length < 6) return json({ error: "Senha inválida (mín. 6 caracteres)." }, 400);
      const { error } = await admin.auth.admin.updateUserById(user_id, { password: senha });
      if (error) throw error;
      return json({ ok: true });
    }

    if (body.action === "excluir") {
      const { tenant_id } = body;
      if (!tenant_id) return json({ error: "Empresa não informada." }, 400);
      const { data: usuarios } = await admin.from("profiles").select("id").eq("tenant_id", tenant_id);
      for (const u of usuarios ?? []) await admin.auth.admin.deleteUser(u.id);
      const { error } = await admin.from("tenants").delete().eq("id", tenant_id);
      if (error) throw error;
      return json({ ok: true });
    }

    return json({ error: "Ação desconhecida." }, 400);
  } catch (err) {
    return json({ error: (err as Error)?.message ?? String(err) }, 500);
  }
});
