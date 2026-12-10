import { createSupabaseDiagramHandler } from '../../../backend/supabase-diagram.mjs';

Deno.serve(createSupabaseDiagramHandler(Deno.env.toObject()));
