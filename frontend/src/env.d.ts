interface ImportMetaEnv {
  // Base URL of the API, without a trailing slash (frontend/.env, or the Vercel project settings).
  readonly VITE_API_URL: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
