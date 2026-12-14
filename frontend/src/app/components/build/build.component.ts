import { Component, inject, OnInit, OnDestroy, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, RouterLink } from '@angular/router';
import { ApiService } from '../../services/api.service';
import { BuildStatus } from '../../models/types';
import { TerminalComponent } from '../terminal/terminal.component';
import { computeSha256Hex } from '../../utils/sha256';

@Component({
  selector: 'app-build',
  standalone: true,
  imports: [CommonModule, RouterLink, TerminalComponent],
  template: `
    <div class="build-wrap">
      <!-- Initial Loading Skeleton -->
      @if (isInitialLoad()) {
        <div class="skeleton-head" aria-busy="true" aria-label="Loading build status">
          <span class="skeleton sk-title"></span>
          <span class="skeleton sk-chip"></span>
        </div>
      } @else if (!api.currentBuild() || api.currentBuild()?.status === 'idle') {
        <!-- Empty State -->
        <section class="empty-state" aria-labelledby="empty-build-title">
          <h1 id="empty-build-title">No build running</h1>
          <p>Start a debug or signed release build from a Git repository to stream logs and download an APK.</p>
          <a routerLink="/" class="btn-primary">New build</a>
        </section>
      } @else if (api.currentBuild(); as b) {
        <!-- Top Pipeline Header -->
        <header class="build-head">
          <div class="head-left">
            <a routerLink="/" class="back-link">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" aria-hidden="true">
                <line x1="19" y1="12" x2="5" y2="12"></line>
                <polyline points="12 19 5 12 12 5"></polyline>
              </svg>
              <span>New build</span>
            </a>

            <div class="head-meta">
              <h1 class="repo-title mono" [title]="b.repo_url">{{ b.repo_url }}</h1>
              <div class="meta-line mono">
                @if (b.branch) {
                  <span>branch={{ b.branch }}</span>
                  <span aria-hidden="true">·</span>
                }
                <span>type={{ b.build_type }}</span>
                @if (b.project_type && b.project_type !== 'unknown') {
                  <span aria-hidden="true">·</span>
                  <span>target={{ b.project_type === 'flutter' ? 'flutter' : 'android-gradle' }}</span>
                }
              </div>
            </div>
          </div>

          <!-- Status Chip + Elapsed Time (accessible aria-live) -->
          <div class="head-status" aria-live="polite">
            <div class="status-chip" [ngClass]="'st-' + b.status" data-testid="build-status-chip">
              @if (b.status === 'cloning' || b.status === 'building' || b.status === 'signing') {
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
                  <polyline points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"></polyline>
                </svg>
              } @else if (b.status === 'done') {
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
                  <polyline points="20 6 9 17 4 12"></polyline>
                </svg>
              } @else if (b.status === 'failed') {
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
                  <line x1="18" y1="6" x2="6" y2="18"></line>
                  <line x1="6" y1="6" x2="18" y2="18"></line>
                </svg>
              } @else {
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
                  <rect x="4" y="4" width="16" height="16" rx="1"></rect>
                </svg>
              }
              <span>{{ getStatusLabel(b.status) }}</span>
            </div>

            <div class="elapsed-chip mono tabular" aria-label="Elapsed build time" data-testid="build-elapsed">
              {{ formattedElapsed() }}
            </div>
          </div>
        </header>

        @if (isBuilding()) {
          <span class="inline-progress" role="progressbar" aria-label="Build in progress"></span>
        }

        <!-- Build Error Callout -->
        @if (b.error) {
          <div class="callout callout-error" role="alert">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" aria-hidden="true">
              <circle cx="12" cy="12" r="10"></circle>
              <line x1="12" y1="8" x2="12" y2="12"></line>
              <line x1="12" y1="16" x2="12.01" y2="16"></line>
            </svg>
            <div class="callout-copy">
              <strong>Build failed</strong>
              <p class="mono">{{ b.error }}</p>
            </div>
          </div>
        }

        <!-- Post-Build APK Artifact Download Panel -->
        @if (b.status === 'done' && b.has_apk) {
          <section class="artifact-panel" aria-labelledby="artifact-heading" data-testid="apk-artifact-panel">
            <div class="artifact-info">
              <div class="artifact-head">
                <h2 id="artifact-heading">Build artifact ready</h2>
                <span class="artifact-size mono tabular">{{ formatSize(b.apk_size) }}</span>
              </div>

              <dl class="artifact-meta mono">
                <div class="meta-row">
                  <dt>File</dt>
                  <dd>{{ b.apk_filename }}</dd>
                </div>
                <div class="meta-row">
                  <dt>SHA-256</dt>
                  <dd class="sha-cell">
                    @if (isHashing()) {
                      <span class="skeleton sha-skeleton" aria-label="Computing SHA-256 checksum"></span>
                    } @else if (apkSha256()) {
                      <span class="sha-value" [title]="apkSha256()" data-testid="apk-sha256">{{ apkSha256() }}</span>
                      <button
                        type="button"
                        class="btn-copy-sha"
                        (click)="copySha256()"
                        [attr.aria-label]="shaCopied() ? 'SHA-256 copied' : 'Copy SHA-256 checksum'"
                      >
                        {{ shaCopied() ? 'Copied' : 'Copy' }}
                      </button>
                    } @else {
                      <span class="sha-unavailable">Unavailable</span>
                    }
                  </dd>
                </div>
              </dl>
            </div>

            <div class="artifact-action">
              <a
                [href]="cachedApkBlobUrl() || api.getDownloadApkUrl()"
                [attr.download]="b.apk_filename || 'app.apk'"
                class="btn-download-apk"
                data-testid="download-apk-btn"
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" aria-hidden="true">
                  <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path>
                  <polyline points="7 10 12 15 17 10"></polyline>
                  <line x1="12" y1="15" x2="12" y2="3"></line>
                </svg>
                <span>Download APK</span>
              </a>
            </div>
          </section>

          <!-- Impossible-to-miss, tasteful solid Post-Build VPS Billing Callout -->
          <aside class="billing-callout" role="note" aria-label="VPS billing reminder" data-testid="vps-delete-callout">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" aria-hidden="true">
              <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"></path>
              <line x1="12" y1="9" x2="12" y2="13"></line>
              <line x1="12" y1="17" x2="12.01" y2="17"></line>
            </svg>
            <div class="callout-copy">
              <strong>Delete your VPS now — hourly billing continues while it runs</strong>
              <p>
                Once you have downloaded your APK (and backed up any generated keystore), destroy this server from your cloud provider dashboard so charges stop.
              </p>
            </div>
          </aside>
        }

        <!-- Terminal Window Centerpiece -->
        <app-terminal></app-terminal>

        <!-- Action Controls Bar -->
        <div class="actions-bar">
          <div class="actions-left">
            @if (isBuilding()) {
              <button
                type="button"
                class="btn-danger"
                (click)="onCancel()"
                [disabled]="isCancelling()"
              >
                {{ isCancelling() ? 'Cancelling…' : 'Cancel build' }}
              </button>
            }

            <button
              type="button"
              class="btn-secondary"
              (click)="onCleanup()"
              [disabled]="isBuilding() || isCleaning()"
            >
              @if (isCleaning()) {
                <span>Wiping…</span>
              } @else if (cleanedNotice()) {
                <span>Artifacts wiped</span>
              } @else {
                <span>Wipe temp artifacts</span>
              }
            </button>
          </div>

          <div class="actions-right">
            <button
              type="button"
              [class]="(b.status === 'done' && b.has_apk) ? 'btn-secondary' : 'btn-primary'"
              (click)="goHome()"
            >
              New build
            </button>
          </div>
        </div>
      }
    </div>
  `,
  styles: [`
    .build-wrap {
      max-width: var(--container-max);
      margin: 0 auto;
      padding: var(--space-5) var(--space-5) var(--space-10);
      display: flex;
      flex-direction: column;
      gap: var(--space-4);
    }

    .skeleton-head {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: var(--space-4);
      padding: var(--space-4);
      background: var(--bg-surface);
      border: 1px solid var(--border-subtle);
      border-radius: var(--radius-md);
    }

    .sk-title {
      width: 260px;
      height: 20px;
    }

    .sk-chip {
      width: 110px;
      height: 28px;
    }

    .empty-state {
      background: var(--bg-surface);
      border: 1px solid var(--border-subtle);
      border-radius: var(--radius-md);
      padding: var(--space-8) var(--space-6);
      display: flex;
      flex-direction: column;
      align-items: flex-start;
      gap: var(--space-3);
    }

    .empty-state h1 {
      font-size: var(--text-lg);
      font-weight: 600;
      color: var(--text-primary);
    }

    .empty-state p {
      font-size: var(--text-sm);
      color: var(--text-secondary);
      max-width: 52ch;
    }

    /* Header */
    .build-head {
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: var(--space-4);
      padding: var(--space-4);
      background: var(--bg-surface);
      border: 1px solid var(--border-subtle);
      border-radius: var(--radius-md);
      flex-wrap: wrap;
    }

    .head-left {
      display: flex;
      align-items: flex-start;
      gap: var(--space-3);
      min-width: 0;
      flex: 1;
    }

    .back-link {
      display: inline-flex;
      align-items: center;
      gap: var(--space-1);
      height: 36px;
      padding: 0 var(--space-3);
      background: var(--bg-subtle);
      border: 1px solid var(--border-strong);
      border-radius: var(--radius-sm);
      color: var(--text-secondary);
      font-size: var(--text-xs);
      font-weight: 500;
      text-decoration: none;
      white-space: nowrap;
      flex-shrink: 0;
    }

    .back-link:hover {
      color: var(--text-primary);
      background: var(--bg-hover);
    }

    .head-meta {
      display: flex;
      flex-direction: column;
      gap: 4px;
      min-width: 0;
      flex: 1;
    }

    .repo-title {
      font-size: var(--text-sm);
      font-weight: 600;
      color: var(--text-primary);
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .meta-line {
      display: flex;
      align-items: center;
      gap: var(--space-2);
      font-size: var(--text-xs);
      color: var(--text-muted);
      flex-wrap: wrap;
    }

    .head-status {
      display: flex;
      align-items: center;
      gap: var(--space-2);
      flex-shrink: 0;
    }

    .status-chip {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      height: 32px;
      padding: 0 var(--space-3);
      border-radius: var(--radius-sm);
      font-size: var(--text-xs);
      font-weight: 600;
      border: 1px solid var(--border-subtle);
      white-space: nowrap;
    }

    .st-cloning,
    .st-building,
    .st-signing {
      background: var(--accent-subtle);
      border-color: var(--accent-border);
      color: var(--accent-text);
    }

    .st-done {
      background: var(--sem-success-bg);
      border-color: var(--sem-success-border);
      color: var(--sem-success-text);
    }

    .st-failed {
      background: var(--sem-error-bg);
      border-color: var(--sem-error-border);
      color: var(--sem-error-text);
    }

    .st-cancelled {
      background: var(--bg-subtle);
      border-color: var(--border-strong);
      color: var(--text-secondary);
    }

    .elapsed-chip {
      display: inline-flex;
      align-items: center;
      height: 32px;
      padding: 0 var(--space-3);
      background: var(--bg-subtle);
      border: 1px solid var(--border-subtle);
      border-radius: var(--radius-sm);
      font-size: var(--text-xs);
      color: var(--text-secondary);
    }

    /* Callouts */
    .callout {
      display: flex;
      align-items: flex-start;
      gap: var(--space-3);
      padding: var(--space-3) var(--space-4);
      border-radius: var(--radius-sm);
      font-size: var(--text-sm);
    }

    .callout svg {
      flex-shrink: 0;
      margin-top: 2px;
    }

    .callout-copy {
      display: flex;
      flex-direction: column;
      gap: 4px;
      min-width: 0;
    }

    .callout-copy strong {
      font-weight: 600;
      color: var(--text-primary);
    }

    .callout-error {
      background: var(--sem-error-bg);
      border: 1px solid var(--sem-error-border);
      border-left: 3px solid var(--sem-error);
      color: var(--sem-error-text);
    }

    .callout-error p {
      font-size: var(--text-xs);
      word-break: break-word;
    }

    /* APK Artifact Panel */
    .artifact-panel {
      background: var(--bg-surface);
      border: 1px solid var(--sem-success-border);
      border-left: 3px solid var(--sem-success);
      border-radius: var(--radius-md);
      padding: var(--space-4);
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: var(--space-4);
      flex-wrap: wrap;
    }

    .artifact-info {
      display: flex;
      flex-direction: column;
      gap: var(--space-3);
      min-width: 0;
      flex: 1;
    }

    .artifact-head {
      display: flex;
      align-items: center;
      gap: var(--space-3);
      flex-wrap: wrap;
    }

    .artifact-head h2 {
      font-size: var(--text-base);
      font-weight: 600;
      color: var(--text-primary);
    }

    .artifact-size {
      font-size: var(--text-xs);
      color: var(--sem-success-text);
      background: var(--sem-success-bg);
      border: 1px solid var(--sem-success-border);
      border-radius: var(--radius-xs);
      padding: 1px 6px;
    }

    .artifact-meta {
      display: flex;
      flex-direction: column;
      gap: 6px;
      font-size: var(--text-xs);
    }

    .meta-row {
      display: grid;
      grid-template-columns: 64px 1fr;
      gap: var(--space-2);
      align-items: center;
      min-width: 0;
    }

    .meta-row dt {
      color: var(--text-muted);
    }

    .meta-row dd {
      color: var(--text-primary);
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .sha-cell {
      display: flex;
      align-items: center;
      gap: var(--space-2);
    }

    .sha-value {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      color: var(--text-secondary);
    }

    .sha-skeleton {
      display: inline-block;
      width: 220px;
      max-width: 100%;
      height: 14px;
    }

    .sha-unavailable {
      color: var(--text-muted);
    }

    .btn-copy-sha {
      height: 26px;
      padding: 0 var(--space-2);
      background: var(--bg-subtle);
      border: 1px solid var(--border-strong);
      border-radius: var(--radius-xs);
      font-family: var(--font-sans);
      font-size: var(--text-xs);
      color: var(--text-primary);
      flex-shrink: 0;
    }

    .btn-copy-sha:hover {
      background: var(--bg-hover);
    }

    .artifact-action {
      flex-shrink: 0;
    }

    .btn-download-apk {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: var(--space-2);
      height: var(--touch-min);
      padding: 0 var(--space-5);
      background: var(--accent);
      color: var(--accent-ink);
      font-weight: 600;
      font-size: var(--text-base);
      border-radius: var(--radius-sm);
      text-decoration: none;
      white-space: nowrap;
    }

    .btn-download-apk:hover {
      background: var(--accent-hover);
    }

    /* Post-Build VPS Billing Callout */
    .billing-callout {
      display: flex;
      align-items: flex-start;
      gap: var(--space-3);
      padding: var(--space-4);
      background: var(--sem-warning-bg);
      border: 1px solid var(--sem-warning-border);
      border-left: 4px solid var(--sem-warning);
      border-radius: var(--radius-sm);
      color: var(--sem-warning-text);
      font-size: var(--text-sm);
    }

    .billing-callout svg {
      flex-shrink: 0;
      margin-top: 2px;
      color: var(--sem-warning);
    }

    /* Bottom Actions Bar */
    .actions-bar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: var(--space-3);
      flex-wrap: wrap;
    }

    .actions-left,
    .actions-right {
      display: flex;
      align-items: center;
      gap: var(--space-2);
    }

    .btn-primary,
    .btn-secondary,
    .btn-danger {
      height: var(--touch-min);
      padding: 0 var(--space-4);
      border-radius: var(--radius-sm);
      font-size: var(--text-sm);
      font-weight: 500;
      white-space: nowrap;
      text-decoration: none;
    }

    .btn-primary {
      background: var(--accent);
      color: var(--accent-ink);
      font-weight: 600;
    }

    .btn-primary:hover:not(:disabled) {
      background: var(--accent-hover);
    }

    .btn-secondary {
      background: var(--bg-surface);
      border: 1px solid var(--border-strong);
      color: var(--text-primary);
    }

    .btn-secondary:hover:not(:disabled) {
      background: var(--bg-hover);
    }

    .btn-secondary:disabled {
      opacity: 0.45;
    }

    .btn-danger {
      background: var(--sem-error-bg);
      border: 1px solid var(--sem-error-border);
      color: var(--sem-error-text);
    }

    .btn-danger:hover:not(:disabled) {
      opacity: 0.9;
    }

    .btn-danger:disabled {
      opacity: 0.45;
    }

    @media (max-width: 640px) {
      .build-wrap {
        padding: var(--space-4) var(--space-3) var(--space-8);
      }

      .build-head {
        padding: var(--space-3);
        gap: var(--space-3);
      }

      .head-left {
        width: 100%;
        flex-direction: column;
        gap: var(--space-2);
      }

      .back-link {
        height: var(--touch-min);
      }

      .head-status {
        width: 100%;
        justify-content: space-between;
      }

      .artifact-panel {
        flex-direction: column;
        align-items: stretch;
      }

      .artifact-action,
      .btn-download-apk {
        width: 100%;
      }

      .btn-copy-sha {
        height: 36px;
        padding: 0 var(--space-3);
      }

      .actions-bar {
        flex-direction: column;
        align-items: stretch;
      }

      .actions-left {
        width: 100%;
      }

      .actions-left button {
        flex: 1 1 0;
        min-width: 0;
        padding: 0 var(--space-2);
      }

      .actions-right,
      .actions-right button {
        width: 100%;
      }
    }
  `]
})
export class BuildComponent implements OnInit, OnDestroy {
  readonly api = inject(ApiService);
  private readonly router = inject(Router);

  isInitialLoad = signal(true);
  isCancelling = signal(false);
  isCleaning = signal(false);
  cleanedNotice = signal(false);
  formattedElapsed = signal('00:00');

  apkSha256 = signal<string>('');
  isHashing = signal(false);
  shaCopied = signal(false);
  cachedApkBlobUrl = signal<string | null>(null);

  private hashedBuildId = '';
  private pollInterval: ReturnType<typeof setInterval> | null = null;
  private timerInterval: ReturnType<typeof setInterval> | null = null;
  private secondsCount = 0;

  ngOnInit(): void {
    this.refreshStatus();

    this.pollInterval = setInterval(() => {
      this.refreshStatus();
    }, 3000);

    this.timerInterval = setInterval(() => {
      if (this.isBuilding()) {
        this.secondsCount++;
        this.updateFormattedTime();
      }
    }, 1000);
  }

  ngOnDestroy(): void {
    if (this.pollInterval) clearInterval(this.pollInterval);
    if (this.timerInterval) clearInterval(this.timerInterval);
    const url = this.cachedApkBlobUrl();
    if (url) URL.revokeObjectURL(url);
  }

  private refreshStatus(): void {
    this.api.getBuildStatus().subscribe({
      next: (status: BuildStatus) => {
        this.isInitialLoad.set(false);
        if (status.duration_seconds >= 0) {
          this.secondsCount = status.duration_seconds;
          this.updateFormattedTime();
        }
        if (status.status === 'done' && status.has_apk && status.id !== this.hashedBuildId) {
          void this.computeApkChecksum(status.id);
        }
      },
      error: () => {
        this.isInitialLoad.set(false);
      }
    });
  }

  private async computeApkChecksum(buildId: string): Promise<void> {
    this.hashedBuildId = buildId;
    this.isHashing.set(true);
    this.apkSha256.set('');

    try {
      const res = await fetch(this.api.getDownloadApkUrl());
      if (!res.ok) {
        this.isHashing.set(false);
        return;
      }
      const buffer = await res.arrayBuffer();
      const digest = await computeSha256Hex(buffer);
      this.apkSha256.set(digest);

      const prevUrl = this.cachedApkBlobUrl();
      if (prevUrl) URL.revokeObjectURL(prevUrl);
      const blob = new Blob([buffer], { type: 'application/vnd.android.package-archive' });
      this.cachedApkBlobUrl.set(URL.createObjectURL(blob));
    } catch {
      this.apkSha256.set('');
    } finally {
      this.isHashing.set(false);
    }
  }

  copySha256(): void {
    const val = this.apkSha256();
    if (!val) return;
    navigator.clipboard.writeText(val).then(() => {
      this.shaCopied.set(true);
      setTimeout(() => this.shaCopied.set(false), 2000);
    });
  }

  formatSize(bytes: number): string {
    if (!bytes || bytes <= 0) return '0 B';
    if (bytes >= 1024 * 1024) {
      return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
    }
    return `${Math.round(bytes / 1024)} KB`;
  }

  private updateFormattedTime(): void {
    const hrs = Math.floor(this.secondsCount / 3600);
    const rem = this.secondsCount % 3600;
    const mins = Math.floor(rem / 60);
    const secs = rem % 60;
    const mStr = mins < 10 ? `0${mins}` : `${mins}`;
    const sStr = secs < 10 ? `0${secs}` : `${secs}`;
    if (hrs > 0) {
      const hStr = hrs < 10 ? `0${hrs}` : `${hrs}`;
      this.formattedElapsed.set(`${hStr}:${mStr}:${sStr}`);
    } else {
      this.formattedElapsed.set(`${mStr}:${sStr}`);
    }
  }

  isBuilding(): boolean {
    const s = this.api.currentBuild()?.status;
    return s === 'cloning' || s === 'building' || s === 'signing';
  }

  getStatusLabel(status: string): string {
    switch (status) {
      case 'cloning': return 'Cloning';
      case 'building': return 'Building';
      case 'signing': return 'Signing';
      case 'done': return 'Done';
      case 'failed': return 'Failed';
      case 'cancelled': return 'Cancelled';
      default: return status;
    }
  }

  goHome(): void {
    this.router.navigate(['/']);
  }

  onCancel(): void {
    this.isCancelling.set(true);
    this.api.cancelBuild().subscribe({
      next: () => this.isCancelling.set(false),
      error: () => this.isCancelling.set(false)
    });
  }

  onCleanup(): void {
    this.isCleaning.set(true);
    this.api.cleanupBuild().subscribe({
      next: () => {
        this.isCleaning.set(false);
        this.cleanedNotice.set(true);
        this.apkSha256.set('');
        const prevUrl = this.cachedApkBlobUrl();
        if (prevUrl) {
          URL.revokeObjectURL(prevUrl);
          this.cachedApkBlobUrl.set(null);
        }
        this.api.refreshSystemStatus();
        setTimeout(() => this.cleanedNotice.set(false), 3000);
      },
      error: () => {
        this.isCleaning.set(false);
      }
    });
  }
}
