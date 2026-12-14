import { Component, inject } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { AthenaService } from './core/athena.service';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  template: `
    <header>
      <strong>athenaOne Preview · EHR</strong>
      <nav>
        <a routerLink="/patients" routerLinkActive="on">Patients</a>
        <a routerLink="/patients/new" routerLinkActive="on">New patient</a>
        <a routerLink="/update" routerLinkActive="on">Update patient</a>
        <a routerLink="/schedule" routerLinkActive="on">Schedule</a>
      </nav>
      <span class="badge">{{ mode === 'mock' ? 'Sample data' : 'Sandbox (live)' }}</span>
    </header>
    <main><router-outlet /></main>
  `,
})
export class App {
  mode = inject(AthenaService).mode;
}
