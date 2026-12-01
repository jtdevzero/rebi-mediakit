// A publikus Project URL és publishable/anon key kerülhet ide.
// A service_role / secret kulcs SOHA ne legyen kliensoldali fájlban.
// Üres értékekkel a REBI OS helyi demó módban fut.
window.REBI_SUPABASE_CONFIG = {
  url: "",
  publishableKey: ""
};
// Set after the Cloudflare Worker is deployed and /api/health is verified.
window.REBI_CLOUDFLARE_API = "";
