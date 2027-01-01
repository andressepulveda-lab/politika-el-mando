/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_POLITIKA_IA_URL?: string;
}

declare module "*?url" {
  const src: string;
  export default src;
}
