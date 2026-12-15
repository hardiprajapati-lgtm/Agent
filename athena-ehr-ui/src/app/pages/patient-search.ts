import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Patient } from '../core/nexhealth.models';
import { NexHealthService } from '../core/nexhealth.service';

@Component({
  selector: 'app-patient-search',
  imports: [FormsModule, RouterLink],
  template: `
    <form class="card row" (ngSubmit)="search()">
      <label>Patient name<input name="name" [(ngModel)]="name" placeholder="Leave empty to list newest first" style="min-width:280px" /></label>
      <button [disabled]="loading()">Search</button>
    </form>
    @if (error()) { <p class="msg-bad">{{ error() }}</p> }
    @if (results(); as r) {
      <div class="card">
        <h3>{{ r.length }} patient(s)</h3>
        <table>
          <tr><th>ID</th><th>Name</th><th>DOB</th><th>Phone</th><th>EHR</th><th></th></tr>
          @for (p of r; track p.id) {
            <tr>
              <td>{{ p.id }}</td><td>{{ p.last_name }}, {{ p.first_name }}</td><td>{{ p.bio.date_of_birth }}</td><td>{{ p.bio.phone_number }}</td>
              <td>@if (p.foreign_id) { <span class="tag">synced</span> } @else { <span class="muted">not synced</span> }</td>
              <td><a class="btn" [routerLink]="['/patients', p.id]">Open chart</a></td>
            </tr>
          } @empty { <tr><td colspan="6" class="muted">No matches</td></tr> }
        </table>
      </div>
    }
  `,
})
export class PatientSearch {
  private api = inject(NexHealthService);
  name = '';
  results = signal<Patient[] | null>(null);
  loading = signal(false);
  error = signal('');

  constructor() { this.search(); }

  async search() {
    this.loading.set(true); this.error.set('');
    try { this.results.set(await this.api.searchPatients(this.name)); }
    catch (e: any) { this.error.set(e?.message ?? 'Search failed'); }
    finally { this.loading.set(false); }
  }
}
