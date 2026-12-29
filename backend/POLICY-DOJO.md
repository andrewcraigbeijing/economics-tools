# Policy Dojo

Policy Dojo uses original fictional cases to practise HL Paper 3 policy recommendations. The student states a policy, then defends three distinct reasons and one drawback. Each argument needs a fact from the case. DeepSeek returns a short, deliberately challenging response and decides whether the current step has enough support. This is formative practice, not an IB grade. AI-generated cases should be checked before classroom use.

The static cases work without AI. To enable the debate and new AI cases in the existing Supabase project:

1. Run `supabase/migrations/202612290001_policy_dojo_usage.sql` in the project's SQL editor. It creates a separate daily allowance of 60 DeepSeek calls, shared by all classes, and a service-role-only reservation function. Adjust `econ_policy_dojo_settings.daily_limit` to manage spending; set it to zero to pause paid calls.
2. Deploy `policy-dojo` from this repository with JWT verification disabled, as configured in `supabase/config.toml`. The function reads the already configured `DEEPSEEK_API_KEY`, `STUDENT_CLASS_CODE`, Supabase URL, and service role key. `POLICY_DOJO_MODEL` optionally overrides the default `deepseek-chat`.
3. Check `/functions/v1/policy-dojo/health` reports `{"ready":true}` and test a class-code or teacher-key request through the site.

The browser never receives the DeepSeek key or service role key. A student can use the code from their signed-in class session; a teacher can use their signed-in teacher key. Guests can enter a code for this page. The code stays in page memory. The function requires an allowed site origin and valid access before reserving a call. It sends the fictional case, policy, and recent debate text to DeepSeek. It does not store these texts in the database. Only a daily call count is stored. The model can make mistakes when checking economics or evidence.
