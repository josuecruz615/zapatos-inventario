import { createClient } from '@supabase/supabase-js'
import { BUCKET_FOTOS, SUPABASE_KEY, SUPABASE_URL } from './config'

export const supabase = createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
})

export { BUCKET_FOTOS }
