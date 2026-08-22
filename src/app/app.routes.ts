import { Routes } from '@angular/router';
import { authGuard } from './core/guards/auth.guard';

export const routes: Routes = [
  // Autenticação (layout em branco) — casada antes dos shells de layout
  { path: 'login', loadComponent: () => import('./pages/public/login.component').then((m) => m.LoginPageComponent) },
  { path: 'registro', loadComponent: () => import('./pages/public/register.component').then((m) => m.RegisterPageComponent) },

  // Operação (guardada, layout com sidebar)
  {
    path: 'app',
    canActivate: [authGuard],
    loadComponent: () => import('./components/layout/app-layout.component').then((m) => m.AppLayoutComponent),
    children: [
      { path: '', pathMatch: 'full', loadComponent: () => import('./pages/app/dashboard.component').then((m) => m.DashboardPageComponent) },
      { path: 'patio', loadComponent: () => import('./pages/app/yard.component').then((m) => m.YardPageComponent) },
      { path: 'mapa', loadComponent: () => import('./pages/app/map.component').then((m) => m.MapPageComponent) },
      { path: 'mensalistas', loadComponent: () => import('./pages/app/subscribers.component').then((m) => m.SubscribersPageComponent) },
      { path: 'tarifas', loadComponent: () => import('./pages/app/rates.component').then((m) => m.RatesPageComponent) },
      { path: 'caixa', loadComponent: () => import('./pages/app/cash.component').then((m) => m.CashPageComponent) },
      { path: 'configuracoes', loadComponent: () => import('./pages/app/settings.component').then((m) => m.SettingsPageComponent) },
    ],
  },

  // Site público
  {
    path: '',
    loadComponent: () => import('./components/layout/public-layout.component').then((m) => m.PublicLayoutComponent),
    children: [
      { path: '', pathMatch: 'full', loadComponent: () => import('./pages/public/home.component').then((m) => m.HomePageComponent) },
      { path: 'unidades', loadComponent: () => import('./pages/public/lots.component').then((m) => m.LotsPageComponent) },
      { path: 'unidade/:slug', loadComponent: () => import('./pages/public/lot-detail.component').then((m) => m.LotDetailPageComponent) },
      { path: 'planos', loadComponent: () => import('./pages/public/plans.component').then((m) => m.PlansPageComponent) },
      { path: 'contato', loadComponent: () => import('./pages/public/contact.component').then((m) => m.ContactPageComponent) },
    ],
  },

  // 404
  { path: '**', loadComponent: () => import('./pages/app/not-found.component').then((m) => m.NotFoundPageComponent) },
];
