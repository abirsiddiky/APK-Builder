import { Component, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterOutlet } from '@angular/router';
import { NavbarComponent } from './components/navbar/navbar.component';
import { ApiService } from './services/api.service';
import { ThemeService } from './services/theme.service';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [CommonModule, RouterOutlet, NavbarComponent],
  template: `
    <a class="skip-link" href="#main-content">Skip to main content</a>
    <div class="app-shell">
      @if (api.isAuthenticated()) {
        <app-navbar></app-navbar>
      }
      <main id="main-content" class="app-main" tabindex="-1">
        <router-outlet></router-outlet>
      </main>
    </div>
  `,
  styles: [`
    .app-shell {
      min-height: 100vh;
      display: flex;
      flex-direction: column;
      background-color: var(--bg-canvas);
      color: var(--text-primary);
    }

    .app-main {
      flex: 1;
      outline: none;
    }
  `]
})
export class App {
  readonly api = inject(ApiService);
  readonly theme = inject(ThemeService);
}
