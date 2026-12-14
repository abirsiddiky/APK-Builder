import { Component, inject, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { ApiService } from '../../services/api.service';
import { BuildRequest, CustomIconSelection } from '../../models/types';
import { KeystoreModalComponent, SelectedKeystore } from '../keystore-modal/keystore-modal.component';
import { AppIconPickerComponent } from '../app-icon-picker/app-icon-picker.component';

@Component({
  selector: 'app-home',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, KeystoreModalComponent, AppIconPickerComponent],
  template: `
    <div class="page-wrap">
      <!-- Active Build Strip -->
      @if (api.currentBuild(); as active) {
        @if (active.status === 'cloning' || active.status === 'building' || active.status === 'signing') {
          <div class="state-strip state-running" role="status" aria-live="polite">
            <div class="state-strip-text">
              <span class="state-dot" aria-hidden="true"></span>
              <span class="state-label">Build in progress</span>
              <span class="state-repo mono">{{ active.repo_url }}</span>
            </div>
            <a routerLink="/build" class="state-link">
              <span>View log</span>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" aria-hidden="true">
                <line x1="5" y1="12" x2="19" y2="12"></line>
                <polyline points="12 5 19 12 12 19"></polyline>
              </svg>
            </a>
          </div>
        } @else if (active.status === 'done' && active.has_apk) {
          <div class="state-strip state-done" role="status">
            <div class="state-strip-text">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" aria-hidden="true">
                <polyline points="20 6 9 17 4 12"></polyline>
              </svg>
              <span class="state-label">Previous APK ready</span>
              <span class="state-repo mono">{{ active.apk_filename }}</span>
            </div>
            <a routerLink="/build" class="state-link">
              <span>Open download</span>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" aria-hidden="true">
                <line x1="5" y1="12" x2="19" y2="12"></line>
                <polyline points="12 5 19 12 12 19"></polyline>
              </svg>
            </a>
          </div>
        }
      }

      <section class="workspace-panel" aria-labelledby="new-build-heading">
        <header class="workspace-head">
          <div>
            <h1 id="new-build-heading">New build</h1>
            <p class="workspace-sub">Clone a Gradle or Flutter repository and compile an Android APK.</p>
          </div>
        </header>

        @if (errorMessage()) {
          <div class="error-callout" role="alert" aria-live="polite">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" aria-hidden="true">
              <circle cx="12" cy="12" r="10"></circle>
              <line x1="12" y1="8" x2="12" y2="12"></line>
              <line x1="12" y1="16" x2="12.01" y2="16"></line>
            </svg>
            <span>{{ errorMessage() }}</span>
          </div>
        }

        <form (ngSubmit)="onSubmit()" class="build-form" novalidate>
          <!-- Repository Details -->
          <div class="form-section">
            <div class="field">
              <label for="repo-url">Repository URL</label>
              <input
                id="repo-url"
                type="url"
                [(ngModel)]="form.repo_url"
                name="repo_url"
                placeholder="https://github.com/owner/repository.git…"
                required
                autocomplete="off"
                spellcheck="false"
                class="mono"
                aria-describedby="repo-url-hint"
              />
              <span id="repo-url-hint" class="field-hint">HTTPS Git repository containing Gradle or Flutter Android sources.</span>
            </div>

            <div class="field-grid">
              <div class="field">
                <label for="repo-branch">
                  Branch
                  <span class="opt-tag">Optional</span>
                </label>
                <input
                  id="repo-branch"
                  type="text"
                  [(ngModel)]="form.branch"
                  name="branch"
                  placeholder="Default branch (e.g. main)…"
                  autocomplete="off"
                  spellcheck="false"
                  class="mono"
                />
              </div>

              <div class="field">
                <label for="repo-token">
                  GitHub token
                  <span class="opt-tag">Private repos</span>
                </label>
                <div class="input-with-action">
                  <input
                    id="repo-token"
                    [type]="showToken() ? 'text' : 'password'"
                    [(ngModel)]="form.git_token"
                    name="git_token"
                    placeholder="ghp_… (masked, never saved)"
                    autocomplete="off"
                    spellcheck="false"
                    class="mono"
                  />
                  <button
                    type="button"
                    class="reveal-btn"
                    (click)="showToken.set(!showToken())"
                    [attr.aria-label]="showToken() ? 'Hide GitHub token' : 'Show GitHub token'"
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
            </div>
          </div>

          <!-- Build Type -->
          <div class="form-section">
            <div class="field">
              <span class="field-label" id="build-type-label">Build type</span>
              <div class="segmented" role="radiogroup" aria-labelledby="build-type-label">
                <button
                  type="button"
                  role="radio"
                  [attr.aria-checked]="form.build_type === 'debug'"
                  class="seg-btn"
                  [class.active]="form.build_type === 'debug'"
                  (click)="setBuildType('debug')"
                >
                  <span class="seg-title">Debug</span>
                  <span class="seg-sub">Signed with Android debug key</span>
                </button>

                <button
                  type="button"
                  role="radio"
                  [attr.aria-checked]="form.build_type === 'release'"
                  class="seg-btn"
                  [class.active]="form.build_type === 'release'"
                  (click)="setBuildType('release')"
                >
                  <span class="seg-title">Signed release</span>
                  <span class="seg-sub">Aligned and signed with your RSA keystore</span>
                </button>
              </div>
            </div>

            @if (form.build_type === 'release') {
              <div class="keystore-bar" [class.configured]="!!selectedKeystore()">
                <div class="keystore-info">
                  @if (selectedKeystore(); as ks) {
                    <span class="ks-status ks-ok">Keystore configured</span>
                    <span class="ks-detail mono">alias={{ ks.alias }} · {{ ks.source }}</span>
                  } @else {
                    <span class="ks-status ks-missing">Keystore required</span>
                    <span class="ks-detail">Generate a new RSA 2048 keystore or upload an existing .jks / .keystore file.</span>
                  }
                </div>
                <button
                  type="button"
                  class="btn-secondary"
                  (click)="isKeystoreModalOpen.set(true)"
                  data-testid="configure-keystore-btn"
                >
                  {{ selectedKeystore() ? 'Change keystore' : 'Configure keystore' }}
                </button>
              </div>
            }
          </div>

          <!-- Custom App Icon -->
          <div class="form-section">
            <app-icon-picker (selectionChange)="onIconSelectionChange($event)"></app-icon-picker>
          </div>

          <!-- Primary Action -->
          <div class="form-actions">
            <button
              type="submit"
              class="btn-primary"
              [disabled]="isStarting() || iconSelection().isUploading || !form.repo_url.trim() || (form.build_type === 'release' && !selectedKeystore())"
              data-testid="start-build-btn"
            >
              @if (isStarting()) {
                <span>Starting build…</span>
              } @else if (iconSelection().isUploading) {
                <span>Validating icon…</span>
              } @else {
                <span>Start build</span>
              }
            </button>

            @if (isStarting()) {
              <span class="inline-progress" role="progressbar" aria-label="Starting build"></span>
            }
          </div>
        </form>
      </section>
    </div>

    @if (isKeystoreModalOpen()) {
      <app-keystore-modal
        (keystoreSelected)="onKeystoreSelected($event)"
        (close)="isKeystoreModalOpen.set(false)"
      ></app-keystore-modal>
    }
  `,
  styles: [`
    .page-wrap {
      max-width: var(--container-narrow);
      margin: 0 auto;
      padding: var(--space-6) var(--space-5) var(--space-10);
      display: flex;
      flex-direction: column;
      gap: var(--space-4);
    }

    .state-strip {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: var(--space-3);
      padding: var(--space-3) var(--space-4);
      border-radius: var(--radius-sm);
      border: 1px solid var(--border-subtle);
      background: var(--bg-surface);
      font-size: var(--text-sm);
      flex-wrap: wrap;
    }

    .state-running {
      border-left: 3px solid var(--accent);
    }

    .state-done {
      border-left: 3px solid var(--sem-success);
    }

    .state-strip-text {
      display: flex;
      align-items: center;
      gap: var(--space-2);
      min-width: 0;
      flex: 1;
    }

    .state-dot {
      width: 8px;
      height: 8px;
      border-radius: 50%;
      background: var(--accent);
      flex-shrink: 0;
    }

    .state-done svg {
      color: var(--sem-success);
      flex-shrink: 0;
    }

    .state-label {
      font-weight: 600;
      color: var(--text-primary);
      white-space: nowrap;
    }

    .state-repo {
      color: var(--text-muted);
      font-size: var(--text-xs);
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .state-link {
      display: inline-flex;
      align-items: center;
      gap: var(--space-1);
      color: var(--accent-text);
      font-weight: 500;
      font-size: var(--text-sm);
      text-decoration: none;
      white-space: nowrap;
      min-height: 36px;
      padding: 0 var(--space-2);
      border-radius: var(--radius-sm);
    }

    .state-link:hover {
      background: var(--accent-subtle);
    }

    .workspace-panel {
      background: var(--bg-surface);
      border: 1px solid var(--border-subtle);
      border-radius: var(--radius-md);
      padding: var(--space-6);
      display: flex;
      flex-direction: column;
      gap: var(--space-6);
    }

    .workspace-head {
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: var(--space-4);
      padding-bottom: var(--space-4);
      border-bottom: 1px solid var(--border-subtle);
    }

    h1 {
      font-size: var(--text-xl);
      font-weight: 600;
      line-height: var(--leading-tight);
      color: var(--text-primary);
      text-wrap: balance;
    }

    .workspace-sub {
      margin-top: var(--space-1);
      font-size: var(--text-sm);
      color: var(--text-secondary);
    }

    .error-callout {
      display: flex;
      align-items: flex-start;
      gap: var(--space-2);
      padding: var(--space-3) var(--space-4);
      background: var(--sem-error-bg);
      border: 1px solid var(--sem-error-border);
      border-left: 3px solid var(--sem-error);
      border-radius: var(--radius-sm);
      color: var(--sem-error-text);
      font-size: var(--text-sm);
    }

    .error-callout svg {
      flex-shrink: 0;
      margin-top: 2px;
      color: var(--sem-error);
    }

    .build-form {
      display: flex;
      flex-direction: column;
      gap: var(--space-6);
    }

    .form-section {
      display: flex;
      flex-direction: column;
      gap: var(--space-4);
    }

    .field {
      display: flex;
      flex-direction: column;
      gap: var(--space-2);
      min-width: 0;
    }

    label,
    .field-label {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: var(--space-2);
      font-size: var(--text-sm);
      font-weight: 500;
      color: var(--text-primary);
    }

    .opt-tag {
      font-size: var(--text-xs);
      font-weight: 400;
      color: var(--text-muted);
    }

    .field-hint {
      font-size: var(--text-xs);
      color: var(--text-muted);
    }

    .field-grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: var(--space-4);
    }

    .input-with-action {
      position: relative;
      display: flex;
      align-items: center;
    }

    .input-with-action input {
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

    /* Segmented control */
    .segmented {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: var(--space-2);
      padding: var(--space-1);
      background: var(--bg-subtle);
      border: 1px solid var(--border-subtle);
      border-radius: var(--radius-sm);
    }

    .seg-btn {
      display: flex;
      flex-direction: column;
      align-items: flex-start;
      justify-content: center;
      gap: 2px;
      min-height: 54px;
      padding: var(--space-2) var(--space-3);
      border-radius: var(--radius-xs);
      border: 1px solid transparent;
      background: transparent;
      text-align: left;
    }

    .seg-btn:hover:not(.active) {
      background: var(--bg-hover);
    }

    .seg-btn.active {
      background: var(--accent-subtle);
      border-color: var(--accent);
    }

    .seg-title {
      font-size: var(--text-base);
      font-weight: 600;
      color: var(--text-primary);
    }

    .seg-sub {
      font-size: var(--text-xs);
      font-weight: 400;
      color: var(--text-muted);
    }

    /* Keystore bar */
    .keystore-bar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: var(--space-4);
      padding: var(--space-3) var(--space-4);
      background: var(--bg-subtle);
      border: 1px solid var(--border-subtle);
      border-left: 3px solid var(--sem-warning);
      border-radius: var(--radius-sm);
    }

    .keystore-bar.configured {
      border-left-color: var(--sem-success);
    }

    .keystore-info {
      display: flex;
      flex-direction: column;
      gap: 2px;
      min-width: 0;
    }

    .ks-status {
      font-size: var(--text-sm);
      font-weight: 600;
    }

    .ks-ok {
      color: var(--sem-success-text);
    }

    .ks-missing {
      color: var(--sem-warning-text);
    }

    .ks-detail {
      font-size: var(--text-xs);
      color: var(--text-secondary);
      overflow: hidden;
      text-overflow: ellipsis;
    }

    .btn-secondary {
      height: var(--touch-min);
      padding: 0 var(--space-4);
      background: var(--bg-surface);
      border: 1px solid var(--border-strong);
      border-radius: var(--radius-sm);
      color: var(--text-primary);
      font-size: var(--text-sm);
      white-space: nowrap;
      flex-shrink: 0;
    }

    .btn-secondary:hover {
      background: var(--bg-hover);
    }

    /* Submit bar */
    .form-actions {
      display: flex;
      flex-direction: column;
      gap: var(--space-3);
      padding-top: var(--space-4);
      border-top: 1px solid var(--border-subtle);
    }

    .btn-primary {
      height: var(--touch-min);
      padding: 0 var(--space-6);
      background: var(--accent);
      color: var(--accent-ink);
      font-size: var(--text-base);
      font-weight: 600;
      border-radius: var(--radius-sm);
      align-self: flex-start;
      min-width: 160px;
    }

    .btn-primary:hover:not(:disabled) {
      background: var(--accent-hover);
    }

    .btn-primary:disabled {
      opacity: 1;
      background: var(--btn-disabled-bg);
      color: var(--btn-disabled-text);
      border: 1px solid var(--btn-disabled-border);
    }

    @media (max-width: 640px) {
      .page-wrap {
        padding: var(--space-4) var(--space-3) var(--space-8);
      }

      .workspace-panel {
        padding: var(--space-4);
        gap: var(--space-5);
      }

      .field-grid,
      .segmented {
        grid-template-columns: 1fr;
      }

      .keystore-bar {
        flex-direction: column;
        align-items: stretch;
        gap: var(--space-3);
      }

      .btn-secondary,
      .btn-primary {
        width: 100%;
      }
    }
  `]
})
export class HomeComponent implements OnInit {
  readonly api = inject(ApiService);
  private readonly router = inject(Router);

  isStarting = signal(false);
  errorMessage = signal('');
  showToken = signal(false);
  isKeystoreModalOpen = signal(false);
  selectedKeystore = signal<SelectedKeystore | null>(null);
  iconSelection = signal<CustomIconSelection>({
    useCustom: false,
    iconId: '',
    cropMode: 'crop',
    fitBgColor: '#FFFFFF',
    bgColor: '#FFFFFF',
    fallbackToOriginal: false,
    isUploading: false
  });

  form: BuildRequest = {
    repo_url: '',
    branch: '',
    git_token: '',
    build_type: 'debug'
  };

  ngOnInit(): void {
    this.api.refreshSystemStatus();
  }

  setBuildType(type: 'debug' | 'release'): void {
    this.form.build_type = type;
    if (type === 'release' && !this.selectedKeystore()) {
      this.isKeystoreModalOpen.set(true);
    }
  }

  onKeystoreSelected(ks: SelectedKeystore): void {
    this.selectedKeystore.set(ks);
  }

  onIconSelectionChange(sel: CustomIconSelection): void {
    this.iconSelection.set(sel);
  }

  onSubmit(): void {
    const trimmedUrl = this.form.repo_url.trim();
    if (!trimmedUrl) {
      this.errorMessage.set('Repository URL is required.');
      return;
    }

    if (!trimmedUrl.startsWith('https://')) {
      this.errorMessage.set('Repository URL must start with https://');
      return;
    }

    if (this.form.build_type === 'release') {
      const ks = this.selectedKeystore();
      if (!ks) {
        this.errorMessage.set('Configure a release keystore before starting a signed build.');
        return;
      }
      this.form.keystore_id = ks.id;
      this.form.keystore_alias = ks.alias;
      this.form.store_password = ks.storePassword;
      this.form.key_password = ks.keyPassword;
    }

    const payload: BuildRequest = {
      ...this.form,
      repo_url: trimmedUrl
    };

    const iconSel = this.iconSelection();
    if (iconSel.useCustom && iconSel.iconId) {
      payload.icon_id = iconSel.iconId;
      payload.icon_crop_mode = iconSel.cropMode;
      payload.icon_fit_bg_color = iconSel.fitBgColor;
      payload.icon_bg_color = iconSel.bgColor;
      payload.icon_fallback = iconSel.fallbackToOriginal;
    } else {
      delete payload.icon_id;
      delete payload.icon_crop_mode;
      delete payload.icon_fit_bg_color;
      delete payload.icon_bg_color;
      delete payload.icon_fallback;
    }

    this.isStarting.set(true);
    this.errorMessage.set('');

    this.api.startBuild(payload).subscribe({
      next: () => {
        this.isStarting.set(false);
        this.router.navigate(['/build']);
      },
      error: (err) => {
        this.isStarting.set(false);
        this.errorMessage.set(err.error?.error || 'Failed to start build.');
      }
    });
  }
}
