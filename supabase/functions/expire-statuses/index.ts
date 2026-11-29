import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

Deno.serve(async () => {
  const supabase = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
  );
  const { data, error } = await supabase.rpc('expire_evening_statuses');
  if (error)
    return new Response(JSON.stringify({ ok: false, error: error.message }), { status: 500 });
  // Added with migration 0012. Until it is applied this call fails and is reported, not hidden.
  const { data: expiredRequests, error: requestsError } =
    await supabase.rpc('expire_catch_requests');
  if (requestsError)
    return new Response(
      JSON.stringify({ ok: false, expired: data, error: requestsError.message }),
      { status: 500 },
    );
  return new Response(
    JSON.stringify({ ok: true, expired: data, expiredInvitations: expiredRequests }),
  );
});
