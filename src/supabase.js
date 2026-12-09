import { createClient } from "@supabase/supabase-js";

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;
const developmentSupabaseUrl = "https://rapfqwugasrfdbkonoda.supabase.co";
export const isDevelopmentSupabaseProject = import.meta.env.DEV
  && supabaseUrl === developmentSupabaseUrl;

if (import.meta.env.DEV) {
  if (supabaseUrl !== developmentSupabaseUrl) {
    throw new Error(`Local development must use ${developmentSupabaseUrl}. Check VITE_SUPABASE_URL in .env.development.local.`);
  }
  if (!supabaseAnonKey) {
    throw new Error("Missing VITE_SUPABASE_ANON_KEY in .env.development.local.");
  }
}

export const supabase = supabaseUrl && supabaseAnonKey
  ? createClient(supabaseUrl, supabaseAnonKey)
  : null;