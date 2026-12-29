// Borra solo la cuenta del usuario autenticado y sus datos.
// Publicar con la CLI de Supabase. La service role vive solo en el servidor.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.116.0';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type'
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'method' }), { status: 405, headers: { ...cors, 'Content-Type': 'application/json' } });
  }

  const url = Deno.env.get('SUPABASE_URL') || '';
  const anon = Deno.env.get('SUPABASE_ANON_KEY') || '';
  const service = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '';
  const auth = req.headers.get('Authorization') || '';
  if (!url || !anon || !service || !auth) {
    return new Response(JSON.stringify({ error: 'config' }), { status: 500, headers: { ...cors, 'Content-Type': 'application/json' } });
  }

  const userClient = createClient(url, anon, { global: { headers: { Authorization: auth } } });
  const { data: userData, error: userError } = await userClient.auth.getUser();
  const user = userData && userData.user;
  if (userError || !user || !user.id) {
    return new Response(JSON.stringify({ error: 'auth' }), { status: 401, headers: { ...cors, 'Content-Type': 'application/json' } });
  }

  const admin = createClient(url, service);
  const { error: histError } = await admin.from('historial_polar').delete().eq('paciente_id', user.id);
  if (histError) {
    return new Response(JSON.stringify({ error: 'historial' }), { status: 500, headers: { ...cors, 'Content-Type': 'application/json' } });
  }

  const { error: delError } = await admin.auth.admin.deleteUser(user.id);
  if (delError) {
    return new Response(JSON.stringify({ error: 'cuenta' }), { status: 500, headers: { ...cors, 'Content-Type': 'application/json' } });
  }

  return new Response(JSON.stringify({ ok: true }), { status: 200, headers: { ...cors, 'Content-Type': 'application/json' } });
});
