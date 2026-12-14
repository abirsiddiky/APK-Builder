import { Component, signal, inject, OnInit, OnDestroy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { ApiService } from '../../services/api.service';
import { ThemeService } from '../../services/theme.service';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="login-page">
      <div class="login-bar">
        <div class="brand">
          <svg class="brand-mark" width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
            <rect x="1.5" y="1.5" width="5.5" height="5.5" rx="1" fill="currentColor"></rect>
            <rect x="9" y="1.5" width="5.5" height="5.5" rx="1" stroke="currentColor" stroke-width="1.5"></rect>
            <rect x="1.5" y="9" width="5.5" height="5.5" rx="1" stroke="currentColor" stroke-width="1.5"></rect>
            <rect x="9" y="9" width="5.5" height="5.5" rx="1" stroke="currentColor" stroke-width="1.5"></rect>
          </svg>
          <span class="brand-name">APK Builder</span>
        </div>

        <button
          type="button"
          class="theme-btn"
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
      </div>

      <div class="login-wrap">
        <section class="login-panel" aria-labelledby="login-heading">
          <div class="panel-head">
            <h1 id="login-heading">Sign in</h1>
            <p class="panel-sub">Enter the server admin token to access build controls.</p>
          </div>

          @if (errorMessage()) {
            <div class="callout callout-error" role="alert" aria-live="polite">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" aria-hidden="true">
                <circle cx="12" cy="12" r="10"></circle>
                <line x1="12" y1="8" x2="12" y2="12"></line>
                <line x1="12" y1="16" x2="12.01" y2="16"></line>
              </svg>
              <span>{{ errorMessage() }}</span>
            </div>
          }

          @if (countdown() > 0) {
            <div class="callout callout-warning" role="status" aria-live="polite">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" aria-hidden="true">
                <circle cx="12" cy="12" r="10"></circle>
                <polyline points="12 6 12 12 16 14"></polyline>
              </svg>
              <span class="tabular">Rate limit active. Retry in {{ countdown() }}s.</span>
            </div>
          }

          <form (ngSubmit)="onSubmit()" class="login-form" novalidate>
            <div class="field">
              <label for="admin-token">Admin token</label>
              <div class="input-group">
                <input
                  id="admin-token"
                  [type]="showToken() ? 'text' : 'password'"
                  [(ngModel)]="tokenInput"
                  name="token"
                  placeholder="64-character hex token…"
                  required
                  autocomplete="current-password"
                  spellcheck="false"
                  [disabled]="isLoading() || countdown() > 0"
                  class="mono"
                  aria-describedby="token-source-note"
                />
                <button
                  type="button"
                  class="reveal-btn"
                  (click)="toggleVisibility()"
                  [attr.aria-label]="showToken() ? 'Hide admin token' : 'Show admin token'"
                  [attr.aria-pressed]="showToken()"
                >
                  @if (showToken()) {
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" aria-hidden="true">
                      <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"></path>
                      <line x1="1" y1="1" x2="23" y2="23"></line>
                    </svg>
                  } @else {
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" aria-hidden="true">
                      <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path>
                      <circle cx="12" cy="12" r="3"></circle>
                    </svg>
                  }
                </button>
              </div>
            </div>

            <button
              type="submit"
              class="btn-submit"
              [disabled]="isLoading() || !tokenInput.trim() || countdown() > 0"
            >
              @if (isLoading()) {
                <span>Verifying token…</span>
              } @else {
                <span>Sign in</span>
              }
            </button>

            @if (isLoading()) {
              <span class="inline-progress" role="progressbar" aria-label="Verifying token"></span>
            }
          </form>

          <p id="token-source-note" class="token-note">
            Stored in <code class="mono">/etc/apkbuilder/env</code> during installation
          </p>
        </section>
      </div>
    </div>
  `,
  styles: [`
    .login-page {
      min-height: 100vh;
      display: flex;
      flex-direction: column;
      background: var(--bg-canvas);
    }

    .login-bar {
      height: var(--header-height);
      max-width: var(--container-max);
      width: 100%;
      margin: 0 auto;
      padding: 0 var(--space-5);
      display: flex;
      align-items: center;
      justify-content: space-between;
    }

    .brand {
      display: inline-flex;
      align-items: center;
      gap: var(--space-2);
      font-weight: 600;
      font-size: var(--text-md);
      color: var(--text-primary);
    }

    .brand-mark {
      color: var(--accent);
    }

    .theme-btn {
      width: 36px;
      height: 36px;
      border-radius: var(--radius-sm);
      border: 1px solid var(--border-subtle);
      background: var(--bg-surface);
      color: var(--text-secondary);
    }

    .theme-btn:hover {
      color: var(--text-primary);
      border-color: var(--border-strong);
      background: var(--bg-hover);
    }

    .login-wrap {
      flex: 1;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: var(--space-6) var(--space-4) var(--space-10);
    }

    .login-panel {
      width: 100%;
      max-width: 400px;
      background: var(--bg-surface);
      border: 1px solid var(--border-subtle);
      border-radius: var(--radius-md);
      padding: var(--space-6);
      display: flex;
      flex-direction: column;
      gap: var(--space-5);
    }

    .panel-head {
      display: flex;
      flex-direction: column;
      gap: var(--space-1);
    }

    h1 {
      font-size: var(--text-lg);
      font-weight: 600;
      line-height: var(--leading-tight);
      color: var(--text-primary);
    }

    .panel-sub {
      font-size: var(--text-sm);
      color: var(--text-secondary);
    }

    .callout {
      display: flex;
      align-items: flex-start;
      gap: var(--space-2);
      padding: var(--space-3);
      border-radius: var(--radius-sm);
      font-size: var(--text-sm);
      line-height: var(--leading-snug);
    }

    .callout svg {
      flex-shrink: 0;
      margin-top: 1px;
    }

    .callout-error {
      background: var(--sem-error-bg);
      border: 1px solid var(--sem-error-border);
      color: var(--sem-error-text);
    }

    .callout-warning {
      background: var(--sem-warning-bg);
      border: 1px solid var(--sem-warning-border);
      color: var(--sem-warning-text);
    }

    .login-form {
      display: flex;
      flex-direction: column;
      gap: var(--space-4);
    }

    .field {
      display: flex;
      flex-direction: column;
      gap: var(--space-2);
    }

    label {
      font-size: var(--text-sm);
      font-weight: 500;
      color: var(--text-primary);
    }

    .input-group {
      position: relative;
      display: flex;
      align-items: center;
    }

    .input-group input {
      padding-right: 48px;
    }

    .reveal-btn {
      position: absolute;
      right: 0;
      width: var(--touch-min);
      height: var(--touch-min);
      color: var(--text-muted);
      border-radius: var(--radius-sm);
    }

    .reveal-btn:hover {
      color: var(--text-primary);
    }

    .btn-submit {
      width: 100%;
      height: var(--touch-min);
      background: var(--accent);
      color: var(--accent-ink);
      font-weight: 600;
      font-size: var(--text-base);
      border-radius: var(--radius-sm);
    }

    .btn-submit:hover:not(:disabled) {
      background: var(--accent-hover);
    }

    .btn-submit:disabled {
      opacity: 1;
      background: var(--btn-disabled-bg);
      color: var(--btn-disabled-text);
      border: 1px solid var(--btn-disabled-border);
    }

    .token-note {
      padding-top: var(--space-4);
      border-top: 1px solid var(--border-subtle);
      font-size: var(--text-xs);
      color: var(--text-muted);
      line-height: var(--leading-normal);
    }

    .token-note code {
      color: var(--text-secondary);
      background: var(--bg-subtle);
      border: 1px solid var(--border-subtle);
      border-radius: var(--radius-xs);
      padding: 1px 4px;
    }

    @media (max-width: 640px) {
      .login-bar {
        padding: 0 var(--space-3);
        height: 56px;
      }

      .theme-btn {
        width: var(--touch-min);
        height: var(--touch-min);
      }

      .login-panel {
        padding: var(--space-5) var(--space-4);
      }
    }
  `]
})
export class LoginComponent implements OnInit, OnDestroy {
  private readonly api = inject(ApiService);
  private readonly router = inject(Router);
  readonly theme = inject(ThemeService);

  tokenInput = '';
  showToken = signal(false);
  isLoading = signal(false);
  errorMessage = signal('');
  countdown = signal(0);
  private timer: ReturnType<typeof setInterval> | null = null;

  ngOnInit(): void {
    if (this.api.isAuthenticated()) {
      this.router.navigate(['/']);
    }
  }

  ngOnDestroy(): void {
    if (this.timer) clearInterval(this.timer);
  }

  toggleVisibility(): void {
    this.showToken.update((v) => !v);
  }

  onSubmit(): void {
    const trimmed = this.tokenInput.trim();
    if (!trimmed) {
      this.errorMessage.set('Enter your admin token.');
      return;
    }

    this.isLoading.set(true);
    this.errorMessage.set('');

    this.api.login(trimmed).subscribe({
      next: () => {
        this.isLoading.set(false);
        this.router.navigate(['/']);
      },
      error: (err) => {
        this.isLoading.set(false);
        if (err.status === 429) {
          const wait = err.error?.wait_secs || 60;
          this.startCountdown(wait);
          this.errorMessage.set('Too many failed attempts.');
        } else {
          this.errorMessage.set(err.error?.error || 'Invalid admin token.');
        }
      }
    });
  }

  private startCountdown(seconds: number): void {
    this.countdown.set(seconds);
    if (this.timer) clearInterval(this.timer);
    this.timer = setInterval(() => {
      this.countdown.update((c) => {
        if (c <= 1) {
          if (this.timer) clearInterval(this.timer);
          return 0;
        }
        return c - 1;
      });
    }, 1000);
  }
}
