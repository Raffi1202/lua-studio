import type { Routes } from '@angular/router'
/** Zum Einhängen in die Suite: { path: 'lua-builder', loadChildren: () => import('@lua-builder/ui').then(m => m.LUA_BUILDER_ROUTES) } */
export const LUA_BUILDER_ROUTES: Routes = [{ path: '', loadComponent: () => import('./builder-page').then((m) => m.BuilderPage) }]
