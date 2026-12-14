import { Component, inject } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { SettingsService } from './core/settings.service';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, FormsModule],
  template: `
    <header>
      <strong>athenaOne Preview · EHR</strong>
      <nav>
        <a routerLink="/patients" routerLinkActive="on">Patients</a>
        <a routerLink="/patients/new" routerLinkActive="on">New patient</a>
        <a routerLink="/update" routerLinkActive="on">Update patient</a>
        <a routerLink="/schedule" routerLinkActive="on">Schedule</a>
      </nav>
      <span class="badge">{{ s.liveReady() ? 'Live: New patient → sandbox' : 'Sample data' }}</span>
      <button class="ghost" type="button" (click)="open = !open">Live API</button>
    </header>
    @if (open) {
      <div class="card" style="max-width:1100px;margin:14px auto 0">
        <h3>Live sandbox for New patient (POST /patients)</h3>
        <label style="flex-direction:row;align-items:center;gap:8px"><input type="checkbox" style="min-width:0" [ngModel]="s.live()" (ngModelChange)="s.live.set($event)" /> Send New patient to the real sandbox</label>
        <div class="grid" style="margin-top:8px">
          <label>Base URL<input [ngModel]="s.baseUrl()" (ngModelChange)="s.baseUrl.set($event)" /></label>
          <label>Practice ID<input [ngModel]="s.practiceid()" (ngModelChange)="s.practiceid.set($event)" /></label>
          <label>Bearer token (from Postman step 01)<input type="password" autocomplete="off" [ngModel]="s.token()" (ngModelChange)="s.token.set($event)" /></label>
        </div>
        <p class="muted">The token stays in this tab's memory only and is lost on refresh. Use synthetic patients only. Needs the sandbox to allow browser requests (CORS); the hosted preview blocks outside calls, so run locally.</p>
      </div>
    }
    <main><router-outlet /></main>
  `,
})
export class App {
  s = inject(SettingsService);
  open = false;
}
