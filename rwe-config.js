// Public backend URL only. Never put an API key in this file or in browser storage.
window.RWE_CONFIG = {
  apiUrl: '', // After backend deployment: https://<worker-host>/api/rwe
  diagramApiUrl: '', // Optional approved vision backend: https://<worker-host>/api/diagram-check
  supabase: {
    url: 'https://fvylqvrcgtqoqdyenjce.supabase.co',
    publishableKey: 'sb_publishable_vnAKOOjQ6UGRaKh9tPYUDA_LuVSrpwE',
    submissionsEnabled: false // Enable only after database, accounts, secrets and function are deployed/tested.
  },
  submissionsApiUrl: '' // https://<teacher-backend>/api/submissions; never put class/teacher secrets here
};
