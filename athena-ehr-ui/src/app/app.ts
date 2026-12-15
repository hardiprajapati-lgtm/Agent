import { Component } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  template: `
    <header>
      <strong>NexHealth · eClinicalWorks EHR</strong>
      <nav>
        <a routerLink="/patients" routerLinkActive="on">Patients</a>
        <a routerLink="/patients/new" routerLinkActive="on">New patient</a>
        <a routerLink="/schedule" routerLinkActive="on">Schedule</a>
      </nav>
      <span class="badge">Sample data</span>
    </header>
    <main><router-outlet /></main>
  `,
})
export class App {}
