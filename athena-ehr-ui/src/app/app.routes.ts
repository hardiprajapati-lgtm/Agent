import { Routes } from '@angular/router';

export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'patients' },
  { path: 'patients', loadComponent: () => import('./pages/patient-search').then((m) => m.PatientSearch) },
  { path: 'update', loadComponent: () => import('./pages/patient-update').then((m) => m.PatientUpdate) },
  { path: 'patients/new', loadComponent: () => import('./pages/patient-form').then((m) => m.PatientForm) },
  { path: 'patients/:id/edit', loadComponent: () => import('./pages/patient-form').then((m) => m.PatientForm) },
  { path: 'patients/:id', loadComponent: () => import('./pages/patient-chart').then((m) => m.PatientChart) },
  { path: 'schedule', loadComponent: () => import('./pages/scheduling').then((m) => m.Scheduling) },
];
