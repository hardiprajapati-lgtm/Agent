import { Injectable, computed, signal } from '@angular/core';

/** Live-sandbox settings. The token is held in memory only: never stored, never committed. */
@Injectable({ providedIn: 'root' })
export class SettingsService {
  readonly live = signal(false);
  readonly token = signal('');
  readonly baseUrl = signal('https://api.preview.platform.athenahealth.com');
  readonly practiceid = signal('195900');
  readonly liveReady = computed(() => this.live() && this.token().trim() !== '');
}
