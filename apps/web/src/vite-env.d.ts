/// <reference types="vite/client" />

// Vite types ImportMetaEnv with an `any` index signature. Declaring the
// variables we actually read gives them a real type.
interface ImportMetaEnv {
  readonly VITE_API_BASE_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
