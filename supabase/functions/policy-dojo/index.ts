import { createPolicyDojoHandler } from '../../../backend/policy-dojo.mjs';

Deno.serve(createPolicyDojoHandler(Deno.env.toObject()));
