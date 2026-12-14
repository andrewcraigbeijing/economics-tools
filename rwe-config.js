// Public connection settings only. Never add secret/service-role keys or class/teacher credentials.
window.RWE_CONFIG = {
  apiUrl: '', // After backend deployment: https://<worker-host>/api/rwe
  diagramApiUrl: '', // Optional approved vision backend: https://<worker-host>/api/diagram-check
  supabase: {
    url: 'https://fvylqvrcgtqoqdyenjce.supabase.co',
    publishableKey: 'sb_publishable_vnAKOOjQ6UGRaKh9tPYUDA_LuVSrpwE',
    submissionsEnabled: true, // Deployed function health check confirmed by project owner.
    rweEnabled: true, // The web option appears only when the Edge Function reports ready.
    diagramEnabled: true // The browser enables sending only when the diagram health check reports ready.
  },
  submissionsApiUrl: '' // https://<teacher-backend>/api/submissions; never put class/teacher secrets here
};
