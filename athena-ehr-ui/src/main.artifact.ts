// Build used only for the hosted preview: keeps routing in memory because the
// host's sandbox doesn't allow path-based URLs. `npm start` still uses main.ts.
import { LocationStrategy } from '@angular/common';
import { MockLocationStrategy } from '@angular/common/testing';
import { bootstrapApplication } from '@angular/platform-browser';
import { appConfig } from './app/app.config';
import { App } from './app/app';

bootstrapApplication(App, {
  providers: [...appConfig.providers, { provide: LocationStrategy, useClass: MockLocationStrategy }],
}).catch((err) => console.error(err));
