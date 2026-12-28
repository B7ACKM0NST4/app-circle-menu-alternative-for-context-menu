// Die Tür, die das Programm jedem Plugin in seinen Rahmen stellt.
declare global {
  interface Window {
    readonly menuTorte: { call: (method: string, params?: unknown) => Promise<unknown> };
  }
}

export const call = <T>(method: string, params?: unknown) =>
  window.menuTorte.call(method, params) as Promise<T>;
