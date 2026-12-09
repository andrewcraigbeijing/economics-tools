import {createSupabaseSubmissionHandler} from '../../../backend/supabase-submissions.mjs';
Deno.serve(createSupabaseSubmissionHandler(Deno.env.toObject()));
