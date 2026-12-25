export {}
declare global {
  interface Window { __me?: Promise<Response | null> }
}
