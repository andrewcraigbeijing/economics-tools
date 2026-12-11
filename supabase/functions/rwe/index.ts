import { createSupabaseRweHandler } from '../../../backend/supabase-rwe.mjs';

Deno.serve(createSupabaseRweHandler(Deno.env.toObject()));
