export {}
declare global {
  interface Window {
    __me?: Promise<Response | null>
    /** All three are set up in index.html, because they have to work when the app itself can't load. */
    __started?: boolean
    __repair: () => boolean
  }
}
