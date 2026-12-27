import type { Routes } from '@angular/router'
/** Zum Einhängen in die Suite: { path: 'lua-studio', loadChildren: () => import('@lua-studio/ui').then(m => m.LUA_STUDIO_ROUTES) } */
export const LUA_STUDIO_ROUTES: Routes = [{ path: '', loadComponent: () => import('./studio-page').then((m) => m.StudioPage) }]
