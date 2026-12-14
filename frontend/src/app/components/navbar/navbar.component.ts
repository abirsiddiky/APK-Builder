import { Component, inject, OnInit, OnDestroy, signal, effect } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { ApiService } from '../../services/api.service';
import { ThemeService } from '../../services/theme.service';

@Component({
  selector: 'app-navbar',
  standalone: true,
  imports: [CommonModule, RouterLink, RouterLinkActive],
  template: `
    <header class="topbar">
      <div class="topbar-inner">
        <div class="topbar-left">
          <a routerLink="/" class="brand" aria-label="APK Builder home">
            <svg class="brand-mark" width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
              <rect x="1.5" y="1.5" width="5.5" height="5.5" rx="1" fill="currentColor"></rect>
              <rect x="9" y="1.5" width="5.5" height="5.5" rx="1" stroke="currentColor" stroke-width="1.5"></rect>
              <rect x="1.5" y="9" width="5.5" height="5.5" rx="1" stroke="currentColor" stroke-width="1.5"></rect>
              <rect x="9" y="9" width="5.5" height="5.5" rx="1" stroke="currentColor" stroke-width="1.5"></rect>
            </svg>
            <span class="brand-name">APK Builder</span>
          </a>

          <nav class="primary-nav" aria-label="Primary navigation">
            <a
              routerLink="/"
              routerLinkActive="active"
              [routerLinkActiveOptions]="{ exact: true }"
              class="nav-link"
            >
              New build
            </a>
            <a
              routerLink="/build"
              routerLinkActive="active"
              class="nav-link"
            >
              Build log
              @if (hasActiveBuild()) {
                <span class="live-indicator" aria-label="Build in progress"></span>
              }
            </a>
          </nav>
        </div>

        <div class="topbar-actions">
          <button
            type="button"
            class="icon-btn"
            (click)="theme.toggle()"
            [attr.aria-label]="theme.theme() === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'"
            [title]="theme.theme() === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'"
            data-testid="theme-toggle"
          >
            @if (theme.theme() === 'dark') {
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" aria-hidden="true">
                <circle cx="12" cy="12" r="4"></circle>
                <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"></path>
              </svg>
            } @else {
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" aria-hidden="true">
                <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"></path>
              </svg>
            }
          </button>

          <button
            type="button"
            class="btn-signout"
            (click)="onLogout()"
            aria-label="Sign out"
            title="Sign out"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" aria-hidden="true">
              <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"></path>
              <polyline points="16 17 21 12 16 7"></polyline>
              <line x1="21" y1="12" x2="9" y2="12"></line>
            </svg>
            <span class="signout-label">Sign out</span>
          </button>
        </div>
      </div>

      <!-- Quiet VPS Uptime & Billing Status Bar -->
      <div class="status-strip" role="status" aria-live="off">
        <div class="status-strip-inner">
          <div class="status-item">
            <span class="status-key">Host uptime</span>
            @if (api.systemStatus()) {
              <span class="status-val mono tabular" data-testid="uptime-value">{{ displayUptime() }}</span>
            } @else {
              <span class="skeleton uptime-skeleton" aria-label="Loading uptime"></span>
            }
          </div>
          <span class="status-sep" aria-hidden="true">/</span>
          <span class="status-note">
            <span class="status-note-prefix">Disposable Linux VPS · </span>Billed hourly until deleted
          </span>
        </div>
      </div>
    </header>

    <!-- Tasteful Solid Callout for 60-Minute Idle Warning -->
    @if (api.systemStatus()?.is_idle_warning) {
      <div class="callout-wrap">
        <div class="idle-callout" role="alert">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" aria-hidden="true">
            <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"></path>
            <line x1="12" y1="9" x2="12" y2="13"></line>
            <line x1="12" y1="17" x2="12.01" y2="17"></line>
          </svg>
          <div class="callout-body">
            <strong>Server idle for over {{ api.systemStatus()?.idle_limit_mins ?? 60 }} minutes</strong>
            <span>No recent build activity detected. Delete this VPS from your cloud provider panel to stop hourly billing.</span>
          </div>
        </div>
      </div>
    }
  `,
  styles: [`
    .topbar {
      position: sticky;
      top: 0;
      z-index: var(--z-sticky);
      background: var(--bg-surface);
      border-bottom: 1px solid var(--border-subtle);
    }

    .topbar-inner {
      max-width: var(--container-max);
      margin: 0 auto;
      padding: 0 var(--space-5);
      height: var(--header-height);
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: var(--space-4);
    }

    .topbar-left {
      display: flex;
      align-items: center;
      gap: var(--space-6);
      min-width: 0;
    }

    .brand {
      display: inline-flex;
      align-items: center;
      gap: var(--space-2);
      text-decoration: none;
      color: var(--text-primary);
      font-weight: 600;
      font-size: var(--text-md);
      letter-spacing: -0.01em;
      white-space: nowrap;
      flex-shrink: 0;
      min-height: var(--touch-min);
    }

    .brand-mark {
      color: var(--accent);
      flex-shrink: 0;
    }

    .primary-nav {
      display: flex;
      align-items: center;
      gap: var(--space-1);
    }

    .nav-link {
      position: relative;
      display: inline-flex;
      align-items: center;
      gap: var(--space-2);
      height: var(--header-height);
      padding: 0 var(--space-3);
      font-size: var(--text-base);
      font-weight: 500;
      color: var(--text-secondary);
      text-decoration: none;
      white-space: nowrap;
      border-radius: 0;
      transition: color var(--dur-fast) var(--ease-out), background-color var(--dur-fast) var(--ease-out);
    }

    .nav-link:hover {
      color: var(--text-primary);
      background: var(--bg-hover);
    }

    .nav-link.active {
      color: var(--text-primary);
    }

    .nav-link.active::after {
      content: '';
      position: absolute;
      left: var(--space-3);
      right: var(--space-3);
      bottom: 0;
      height: 2px;
      background: var(--accent);
    }

    .live-indicator {
      width: 6px;
      height: 6px;
      border-radius: 50%;
      background: var(--accent);
    }

    .topbar-actions {
      display: flex;
      align-items: center;
      gap: var(--space-2);
      flex-shrink: 0;
    }

    .icon-btn {
      width: 36px;
      height: 36px;
      border-radius: var(--radius-sm);
      border: 1px solid var(--border-subtle);
      background: var(--bg-subtle);
      color: var(--text-secondary);
    }

    .icon-btn:hover {
      color: var(--text-primary);
      border-color: var(--border-strong);
      background: var(--bg-hover);
    }

    .btn-signout {
      height: 36px;
      padding: 0 var(--space-3);
      border-radius: var(--radius-sm);
      border: 1px solid var(--border-subtle);
      background: var(--bg-subtle);
      color: var(--text-secondary);
      font-size: var(--text-sm);
      white-space: nowrap;
    }

    .btn-signout:hover {
      color: var(--text-primary);
      border-color: var(--border-strong);
      background: var(--bg-hover);
    }

    /* Quiet status strip */
    .status-strip {
      background: var(--bg-subtle);
      border-top: 1px solid var(--border-subtle);
    }

    .status-strip-inner {
      max-width: var(--container-max);
      margin: 0 auto;
      padding: 6px var(--space-5);
      display: flex;
      align-items: center;
      gap: var(--space-3);
      font-size: var(--text-xs);
      color: var(--text-muted);
      min-height: 30px;
    }

    .status-item {
      display: inline-flex;
      align-items: center;
      gap: var(--space-2);
      white-space: nowrap;
      flex-shrink: 0;
    }

    .status-key {
      color: var(--text-muted);
    }

    .status-val {
      color: var(--text-primary);
      font-weight: 500;
    }

    .uptime-skeleton {
      display: inline-block;
      width: 48px;
      height: 12px;
    }

    .status-sep {
      color: var(--text-muted);
      flex-shrink: 0;
    }

    .status-note {
      color: var(--text-muted);
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    /* Solid idle warning callout */
    .callout-wrap {
      max-width: var(--container-max);
      margin: var(--space-4) auto 0;
      padding: 0 var(--space-5);
    }

    .idle-callout {
      display: flex;
      align-items: flex-start;
      gap: var(--space-3);
      padding: var(--space-3) var(--space-4);
      background: var(--sem-warning-bg);
      border: 1px solid var(--sem-warning-border);
      border-left: 3px solid var(--sem-warning);
      border-radius: var(--radius-sm);
      color: var(--sem-warning-text);
      font-size: var(--text-sm);
    }

    .idle-callout svg {
      flex-shrink: 0;
      margin-top: 2px;
      color: var(--sem-warning);
    }

    .callout-body {
      display: flex;
      flex-direction: column;
      gap: 2px;
    }

    .callout-body strong {
      font-weight: 600;
      color: var(--text-primary);
    }

    @media (max-width: 640px) {
      .topbar-inner {
        padding: 0 var(--space-3);
        height: 56px;
        gap: var(--space-2);
      }

      .nav-link {
        height: 56px;
        padding: 0 var(--space-2);
        font-size: var(--text-sm);
      }

      .topbar-left {
        gap: var(--space-3);
      }

      .brand-name {
        font-size: var(--text-base);
      }

      .icon-btn,
      .btn-signout {
        min-width: var(--touch-min);
        min-height: var(--touch-min);
        width: var(--touch-min);
        height: var(--touch-min);
        padding: 0;
      }

      .signout-label {
        display: none;
      }

      .status-strip-inner {
        padding: 6px var(--space-3);
        gap: var(--space-2);
      }

      .status-note-prefix {
        display: none;
      }

      .callout-wrap {
        padding: 0 var(--space-3);
      }
    }
  `]
})
export class NavbarComponent implements OnInit, OnDestroy {
  readonly api = inject(ApiService);
  readonly theme = inject(ThemeService);

  displayUptime = signal<string>('1 min');
  private statusInterval: ReturnType<typeof setInterval> | null = null;
  private tickerInterval: ReturnType<typeof setInterval> | null = null;
  private baseUptimeSeconds = 0;
  private receivedAt = 0;

  constructor() {
    effect(() => {
      const sys = this.api.systemStatus();
      if (sys && sys.uptime_seconds >= 0) {
        this.baseUptimeSeconds = sys.uptime_seconds;
        this.receivedAt = Date.now();
        this.displayUptime.set(this.formatUptime(sys.uptime_seconds));
      }
    });
  }

  ngOnInit(): void {
    this.api.refreshSystemStatus();

    this.statusInterval = setInterval(() => {
      this.api.refreshSystemStatus();
    }, 15000);

    this.tickerInterval = setInterval(() => {
      if (this.receivedAt > 0) {
        const elapsed = Math.floor((Date.now() - this.receivedAt) / 1000);
        this.displayUptime.set(this.formatUptime(this.baseUptimeSeconds + elapsed));
      }
    }, 1000);
  }

  ngOnDestroy(): void {
    if (this.statusInterval) clearInterval(this.statusInterval);
    if (this.tickerInterval) clearInterval(this.tickerInterval);
  }

  hasActiveBuild(): boolean {
    const s = this.api.currentBuild()?.status;
    return s === 'cloning' || s === 'building' || s === 'signing';
  }

  private formatUptime(totalSecs: number): string {
    const totalMins = Math.floor(totalSecs / 60);
    if (totalMins < 1) return '1 min';
    const days = Math.floor(totalMins / (24 * 60));
    const remMins = totalMins % (24 * 60);
    const hours = Math.floor(remMins / 60);
    const mins = remMins % 60;

    if (days > 0) {
      return mins > 0 ? `${days}d ${hours}h ${mins}m` : `${days}d ${hours}h`;
    }
    if (hours > 0) {
      return mins > 0 ? `${hours}h ${mins}m` : `${hours}h`;
    }
    return `${mins} min`;
  }

  onLogout(): void {
    this.api.logout();
  }
}
