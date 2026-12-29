// Borra solo la cuenta del usuario autenticado y sus datos.
// No acepta un id de otra persona. La service role vive solo en el servidor.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.116.0';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-retry-count',
  'Access-Control-Allow-Methods': 'POST, OPTIONS'
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, 'Content-Type': 'application/json' }
  });
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json({ error: 'method' }, 405);

  const url = Deno.env.get('SUPABASE_URL') || '';
  const anon = Deno.env.get('SUPABASE_ANON_KEY') || '';
  const service = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '';
  const auth = req.headers.get('Authorization') || '';
  if (!url || !anon || !service || !auth.startsWith('Bearer ')) return json({ error: 'config' }, 500);

  let body: { confirm?: boolean; user_id?: string; id?: string } = {};
  try { body = await req.json(); } catch { body = {}; }
  if (body.user_id || body.id) return json({ error: 'forbidden' }, 403);
  if (body.confirm !== true) return json({ error: 'confirm' }, 400);

  const userClient = createClient(url, anon, { global: { headers: { Authorization: auth } } });
  const { data: userData, error: userError } = await userClient.auth.getUser();
  const user = userData && userData.user;
  if (userError || !user || !user.id) return json({ error: 'auth' }, 401);

  const admin = createClient(url, service);
  const { error: histError } = await admin.from('historial_polar').delete().eq('paciente_id', user.id);
  if (histError) return json({ error: 'historial' }, 500);

  const { error: delError } = await admin.auth.admin.deleteUser(user.id);
  if (delError) return json({ error: 'cuenta' }, 500);

  return json({ ok: true });
});
