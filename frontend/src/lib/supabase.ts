import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY

if (!url || !key) {
  throw new Error('Supabase settings are missing. Run setup.bat first.')
}

// Used only for sign-up and login. All other data goes through our Flask API.
export const supabase = createClient(url, key)
