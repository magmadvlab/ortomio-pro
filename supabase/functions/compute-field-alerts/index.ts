import {createClient} from 'https://esm.sh/@supabase/supabase-js@2'
import {handleFieldAlerts} from './handler.ts'

Deno.serve(request => handleFieldAlerts(request, token => createClient(
  Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global:{headers:{Authorization:'Bearer '+token}},
    auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}
  }
)))
