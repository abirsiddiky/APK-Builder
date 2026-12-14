import {
  AfterViewInit,
  Component,
  ElementRef,
  HostListener,
  OnDestroy,
  ViewChild,
  inject,
  output,
  signal
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../../services/api.service';
import { KeystoreDetails, KeystoreGenerateRequest } from '../../models/types';

export interface SelectedKeystore {
  id: string;
  alias: string;
  storePassword: string;
  keyPassword: string;
  source: 'uploaded' | 'generated';
  name: string;
}

@Component({
  selector: 'app-keystore-modal',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="modal-backdrop" (click)="onBackdropClick($event)">
      <div
        #dialogEl
        class="modal-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="ks-modal-title"
        (keydown)="onDialogKeydown($event)"
      >
        <div class="modal-header">
          <h2 id="ks-modal-title">Release keystore</h2>
          <button
            type="button"
            class="btn-close"
            (click)="close.emit()"
            aria-label="Close keystore dialog"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" aria-hidden="true">
              <line x1="18" y1="6" x2="6" y2="18"></line>
              <line x1="6" y1="6" x2="18" y2="18"></line>
            </svg>
          </button>
        </div>

        <div class="tab-bar" role="tablist" aria-label="Keystore source">
          <button
            type="button"
            role="tab"
            [attr.aria-selected]="activeTab() === 'generate'"
            class="tab-btn"
            [class.active]="activeTab() === 'generate'"
            (click)="switchTab('generate')"
          >
            Generate new
          </button>
          <button
            type="button"
            role="tab"
            [attr.aria-selected]="activeTab() === 'upload'"
            class="tab-btn"
            [class.active]="activeTab() === 'upload'"
            (click)="switchTab('upload')"
          >
            Upload existing
          </button>
        </div>

        <div class="modal-body">
          @if (errorMessage()) {
            <div class="callout callout-error" role="alert" aria-live="polite">
              <span>{{ errorMessage() }}</span>
            </div>
          }

          <!-- TAB 1: GENERATE NEW KEYSTORE -->
          @if (activeTab() === 'generate') {
            @if (!generatedDetails()) {
              <form id="ks-gen-form" (ngSubmit)="onGenerate()" class="modal-form" novalidate>
                <fieldset class="field-group">
                  <legend>Key credentials</legend>

                  <div class="field-row">
                    <div class="field">
                      <label for="gen-alias">Key alias</label>
                      <input
                        id="gen-alias"
                        type="text"
                        [(ngModel)]="genForm.alias"
                        name="alias"
                        placeholder="upload…"
                        required
                        autocomplete="off"
                        spellcheck="false"
                        class="mono"
                      />
                      @if (genErrors().alias) {
                        <span class="field-err">{{ genErrors().alias }}</span>
                      }
                    </div>

                    <div class="field">
                      <label for="gen-validity">Validity (years)</label>
                      <input
                        id="gen-validity"
                        type="number"
                        [(ngModel)]="genForm.validity_years"
                        name="validity_years"
                        min="1"
                        max="100"
                        class="mono tabular"
                      />
                    </div>
                  </div>

                  <div class="field-row">
                    <div class="field">
                      <label for="gen-storepass">Keystore password</label>
                      <input
                        id="gen-storepass"
                        type="password"
                        [(ngModel)]="genForm.store_password"
                        name="store_password"
                        placeholder="Min 6 characters…"
                        required
                        autocomplete="new-password"
                        spellcheck="false"
                        class="mono"
                      />
                      @if (genErrors().storePassword) {
                        <span class="field-err">{{ genErrors().storePassword }}</span>
                      }
                    </div>

                    <div class="field">
                      <label for="gen-keypass">
                        Key password
                        <span class="opt">Optional</span>
                      </label>
                      <input
                        id="gen-keypass"
                        type="password"
                        [(ngModel)]="genForm.key_password"
                        name="key_password"
                        placeholder="Defaults to store password…"
                        autocomplete="new-password"
                        spellcheck="false"
                        class="mono"
                      />
                      @if (genErrors().keyPassword) {
                        <span class="field-err">{{ genErrors().keyPassword }}</span>
                      }
                    </div>
                  </div>
                </fieldset>

                <fieldset class="field-group">
                  <legend>Certificate identity</legend>

                  <div class="field">
                    <label for="gen-cn">Common name</label>
                    <input
                      id="gen-cn"
                      type="text"
                      [(ngModel)]="genForm.common_name"
                      name="common_name"
                      placeholder="Developer or company name…"
                      required
                      autocomplete="off"
                    />
                    @if (genErrors().commonName) {
                      <span class="field-err">{{ genErrors().commonName }}</span>
                    }
                  </div>

                  <div class="field-row">
                    <div class="field">
                      <label for="gen-org">
                        Organization
                        <span class="opt">Optional</span>
                      </label>
                      <input
                        id="gen-org"
                        type="text"
                        [(ngModel)]="genForm.organization"
                        name="organization"
                        placeholder="Studio or team…"
                        autocomplete="off"
                      />
                    </div>

                    <div class="field">
                      <label for="gen-country">Country code</label>
                      <input
                        id="gen-country"
                        type="text"
                        maxlength="2"
                        [(ngModel)]="genForm.country"
                        name="country"
                        placeholder="US…"
                        autocomplete="off"
                        spellcheck="false"
                        class="mono uppercase-input"
                      />
                    </div>
                  </div>
                </fieldset>

                @if (isSubmitting()) {
                  <span class="inline-progress" role="progressbar" aria-label="Generating RSA 2048 keystore"></span>
                }
              </form>
            } @else {
              <!-- Post-Generation View -->
              <div class="generated-view">
                <div class="callout callout-success" role="status">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" aria-hidden="true">
                    <polyline points="20 6 9 17 4 12"></polyline>
                  </svg>
                  <div class="callout-copy">
                    <strong>Keystore generated</strong>
                    <span class="mono">alias={{ generatedDetails()?.alias }}</span>
                  </div>
                </div>

                <!-- Calm, Prominent Play Store Backup Warning -->
                <div class="callout callout-warning" role="alert">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" aria-hidden="true">
                    <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"></path>
                    <line x1="12" y1="9" x2="12" y2="13"></line>
                    <line x1="12" y1="17" x2="12.01" y2="17"></line>
                  </svg>
                  <div class="callout-copy">
                    <strong>Back up this keystore before closing</strong>
                    <p>
                      You will lose Google Play Store updates permanently if you lose this keystore file or forget its passwords. Download both files now and store them offline.
                    </p>
                  </div>
                </div>

                <div class="download-row">
                  <a
                    [href]="api.getDownloadKeystoreUrl(generatedDetails()!.id)"
                    download
                    class="btn-download"
                  >
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" aria-hidden="true">
                      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path>
                      <polyline points="7 10 12 15 17 10"></polyline>
                      <line x1="12" y1="15" x2="12" y2="3"></line>
                    </svg>
                    <span>Download .keystore</span>
                  </a>

                  <a
                    [href]="api.getDownloadKeystoreInfoUrl(generatedDetails()!.id)"
                    download="info.txt"
                    class="btn-download-secondary"
                  >
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" aria-hidden="true">
                      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path>
                      <polyline points="14 2 14 8 20 8"></polyline>
                    </svg>
                    <span>Download info.txt</span>
                  </a>
                </div>
              </div>
            }
          }

          <!-- TAB 2: UPLOAD EXISTING KEYSTORE -->
          @if (activeTab() === 'upload') {
            <form id="ks-upload-form" (ngSubmit)="onUpload()" class="modal-form" novalidate>
              <div class="field">
                <label for="keystore-file">Keystore file</label>
                <div class="file-drop" [class.has-file]="!!selectedFile">
                  <input
                    type="file"
                    id="keystore-file"
                    (change)="onFileSelected($event)"
                    accept=".jks,.keystore"
                  />
                  <div class="file-drop-content">
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" aria-hidden="true">
                      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path>
                      <polyline points="17 8 12 3 7 8"></polyline>
                      <line x1="12" y1="3" x2="12" y2="15"></line>
                    </svg>
                    @if (selectedFile) {
                      <span class="mono file-selected">{{ selectedFile.name }} ({{ (selectedFile.size / 1024).toFixed(1) }} KB)</span>
                    } @else {
                      <span>Select a .jks or .keystore file</span>
                    }
                  </div>
                </div>
                @if (uploadErrors().file) {
                  <span class="field-err">{{ uploadErrors().file }}</span>
                }
              </div>

              <div class="field">
                <label for="up-alias">Key alias</label>
                <input
                  id="up-alias"
                  type="text"
                  [(ngModel)]="uploadForm.alias"
                  name="alias"
                  placeholder="Alias inside the keystore…"
                  required
                  autocomplete="off"
                  spellcheck="false"
                  class="mono"
                />
                @if (uploadErrors().alias) {
                  <span class="field-err">{{ uploadErrors().alias }}</span>
                }
              </div>

              <div class="field-row">
                <div class="field">
                  <label for="up-storepass">Keystore password</label>
                  <input
                    id="up-storepass"
                    type="password"
                    [(ngModel)]="uploadForm.storePassword"
                    name="storePassword"
                    placeholder="Keystore password…"
                    required
                    autocomplete="off"
                    spellcheck="false"
                    class="mono"
                  />
                  @if (uploadErrors().storePassword) {
                    <span class="field-err">{{ uploadErrors().storePassword }}</span>
                  }
                </div>

                <div class="field">
                  <label for="up-keypass">
                    Key password
                    <span class="opt">Optional</span>
                  </label>
                  <input
                    id="up-keypass"
                    type="password"
                    [(ngModel)]="uploadForm.keyPassword"
                    name="keyPassword"
                    placeholder="Defaults to store password…"
                    autocomplete="off"
                    spellcheck="false"
                    class="mono"
                  />
                </div>
              </div>

              @if (isSubmitting()) {
                <span class="inline-progress" role="progressbar" aria-label="Uploading keystore"></span>
              }
            </form>
          }
        </div>

        <!-- Pinned Modal Footer (always visible on mobile viewports) -->
        <div class="modal-footer">
          @if (activeTab() === 'generate') {
            @if (!generatedDetails()) {
              <button type="button" class="btn-secondary" (click)="close.emit()">Cancel</button>
              <button type="submit" form="ks-gen-form" class="btn-primary" [disabled]="isSubmitting()">
                {{ isSubmitting() ? 'Generating RSA 2048 key…' : 'Generate keystore' }}
              </button>
            } @else {
              <button type="button" class="btn-secondary" (click)="generatedDetails.set(null)">Back</button>
              <button type="button" class="btn-primary" (click)="useGeneratedKeystore()">
                Use this keystore
              </button>
            }
          } @else {
            <button type="button" class="btn-secondary" (click)="close.emit()">Cancel</button>
            <button type="submit" form="ks-upload-form" class="btn-primary" [disabled]="isSubmitting()">
              {{ isSubmitting() ? 'Uploading…' : 'Save keystore' }}
            </button>
          }
        </div>
      </div>
    </div>
  `,
  styles: [`
    .modal-backdrop {
      position: fixed;
      inset: 0;
      background: var(--backdrop-bg);
      z-index: var(--z-modal);
      display: flex;
      align-items: center;
      justify-content: center;
      padding: var(--space-4);
    }

    .modal-dialog {
      background: var(--bg-surface);
      border: 1px solid var(--border-strong);
      border-radius: var(--radius-md);
      box-shadow: var(--shadow-modal);
      width: 100%;
      max-width: 560px;
      max-height: 90vh;
      max-height: 90dvh;
      display: flex;
      flex-direction: column;
      overflow: hidden;
    }

    .modal-header {
      padding: var(--space-4) var(--space-5);
      border-bottom: 1px solid var(--border-subtle);
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: var(--space-3);
    }

    h2 {
      font-size: var(--text-md);
      font-weight: 600;
      color: var(--text-primary);
    }

    .btn-close {
      width: 36px;
      height: 36px;
      border-radius: var(--radius-sm);
      color: var(--text-muted);
    }

    .btn-close:hover {
      background: var(--bg-hover);
      color: var(--text-primary);
    }

    .tab-bar {
      display: grid;
      grid-template-columns: 1fr 1fr;
      border-bottom: 1px solid var(--border-subtle);
      background: var(--bg-subtle);
    }

    .tab-btn {
      height: var(--touch-min);
      font-size: var(--text-sm);
      font-weight: 500;
      color: var(--text-secondary);
      border-bottom: 2px solid transparent;
      border-radius: 0;
    }

    .tab-btn:hover {
      color: var(--text-primary);
    }

    .tab-btn.active {
      color: var(--text-primary);
      background: var(--bg-surface);
      border-bottom-color: var(--accent);
    }

    .modal-body {
      padding: var(--space-5);
      overflow-y: auto;
      display: flex;
      flex-direction: column;
      gap: var(--space-4);
    }

    .modal-form {
      display: flex;
      flex-direction: column;
      gap: var(--space-5);
    }

    .field-group {
      border: none;
      display: flex;
      flex-direction: column;
      gap: var(--space-3);
    }

    .field-group legend {
      font-size: var(--text-xs);
      font-weight: 600;
      color: var(--text-muted);
      margin-bottom: var(--space-2);
    }

    .field-row {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: var(--space-3);
    }

    .field {
      display: flex;
      flex-direction: column;
      gap: var(--space-1);
      min-width: 0;
    }

    label {
      display: flex;
      align-items: center;
      justify-content: space-between;
      font-size: var(--text-xs);
      font-weight: 500;
      color: var(--text-primary);
    }

    .opt {
      font-weight: 400;
      color: var(--text-muted);
    }

    .field-err {
      font-size: var(--text-xs);
      color: var(--sem-error-text);
    }

    .uppercase-input {
      text-transform: uppercase;
    }

    .file-drop {
      position: relative;
      border: 1px dashed var(--border-strong);
      border-radius: var(--radius-sm);
      background: var(--bg-subtle);
      min-height: 60px;
      display: flex;
      align-items: center;
      padding: var(--space-3) var(--space-4);
    }

    .file-drop:hover,
    .file-drop.has-file {
      border-color: var(--accent);
    }

    .file-drop input[type='file'] {
      position: absolute;
      inset: 0;
      opacity: 0;
      cursor: pointer;
      height: 100%;
    }

    .file-drop-content {
      display: flex;
      align-items: center;
      gap: var(--space-3);
      font-size: var(--text-sm);
      color: var(--text-secondary);
      min-width: 0;
    }

    .file-selected {
      color: var(--text-primary);
      font-size: var(--text-xs);
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .callout {
      display: flex;
      align-items: flex-start;
      gap: var(--space-3);
      padding: var(--space-3) var(--space-4);
      border-radius: var(--radius-sm);
      font-size: var(--text-sm);
      line-height: var(--leading-snug);
    }

    .callout svg {
      flex-shrink: 0;
      margin-top: 2px;
    }

    .callout-copy {
      display: flex;
      flex-direction: column;
      gap: 4px;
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

    .callout-success {
      background: var(--sem-success-bg);
      border: 1px solid var(--sem-success-border);
      border-left: 3px solid var(--sem-success);
      color: var(--sem-success-text);
    }

    .callout-warning {
      background: var(--sem-warning-bg);
      border: 1px solid var(--sem-warning-border);
      border-left: 3px solid var(--sem-warning);
      color: var(--sem-warning-text);
    }

    .generated-view {
      display: flex;
      flex-direction: column;
      gap: var(--space-4);
    }

    .download-row {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: var(--space-3);
    }

    .btn-download,
    .btn-download-secondary {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: var(--space-2);
      height: var(--touch-min);
      padding: 0 var(--space-4);
      border-radius: var(--radius-sm);
      text-decoration: none;
      font-size: var(--text-sm);
      font-weight: 500;
    }

    .btn-download {
      background: var(--sem-success-bg);
      border: 1px solid var(--sem-success-border);
      color: var(--sem-success-text);
    }

    .btn-download:hover {
      opacity: 0.9;
    }

    .btn-download-secondary {
      background: var(--bg-subtle);
      border: 1px solid var(--border-strong);
      color: var(--text-primary);
    }

    .btn-download-secondary:hover {
      background: var(--bg-hover);
    }

    .modal-footer {
      display: flex;
      align-items: center;
      justify-content: flex-end;
      gap: var(--space-3);
      padding: var(--space-3) var(--space-5);
      background: var(--bg-surface);
      border-top: 1px solid var(--border-subtle);
      flex-shrink: 0;
    }

    .btn-secondary {
      height: var(--touch-min);
      padding: 0 var(--space-4);
      border: 1px solid var(--border-strong);
      background: var(--bg-subtle);
      color: var(--text-primary);
      border-radius: var(--radius-sm);
      font-size: var(--text-sm);
    }

    .btn-secondary:hover {
      background: var(--bg-hover);
    }

    .btn-primary {
      height: var(--touch-min);
      padding: 0 var(--space-5);
      background: var(--accent);
      color: var(--accent-ink);
      font-weight: 600;
      font-size: var(--text-sm);
      border-radius: var(--radius-sm);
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

    @media (max-width: 560px) {
      .modal-backdrop {
        padding: var(--space-2);
      }

      .modal-header,
      .modal-body {
        padding: var(--space-4);
      }

      .field-row,
      .download-row {
        grid-template-columns: 1fr;
      }

      .modal-footer {
        padding: var(--space-3) var(--space-4);
        display: grid;
        grid-template-columns: auto 1fr;
        gap: var(--space-2);
      }

      .btn-close {
        width: var(--touch-min);
        height: var(--touch-min);
      }
    }
  `]
})
export class KeystoreModalComponent implements AfterViewInit, OnDestroy {
  readonly api = inject(ApiService);

  @ViewChild('dialogEl') dialogRef?: ElementRef<HTMLDivElement>;

  readonly keystoreSelected = output<SelectedKeystore>();
  readonly close = output<void>();

  activeTab = signal<'generate' | 'upload'>('generate');
  isSubmitting = signal(false);
  errorMessage = signal('');
  generatedDetails = signal<KeystoreDetails | null>(null);

  genErrors = signal<{ alias?: string; storePassword?: string; keyPassword?: string; commonName?: string }>({});
  uploadErrors = signal<{ file?: string; alias?: string; storePassword?: string }>({});

  genForm: KeystoreGenerateRequest = {
    alias: 'upload',
    store_password: '',
    key_password: '',
    common_name: '',
    organization: '',
    country: 'US',
    validity_years: 25
  };

  uploadForm = {
    alias: '',
    storePassword: '',
    keyPassword: ''
  };

  selectedFile: File | null = null;
  private previouslyFocused: HTMLElement | null = null;

  ngAfterViewInit(): void {
    this.previouslyFocused = document.activeElement as HTMLElement | null;
    setTimeout(() => this.focusFirstElement(), 0);
  }

  ngOnDestroy(): void {
    this.previouslyFocused?.focus?.();
  }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    this.close.emit();
  }

  onDialogKeydown(event: KeyboardEvent): void {
    if (event.key !== 'Tab') return;
    const focusables = this.getFocusableElements();
    if (focusables.length === 0) return;

    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    const active = document.activeElement;

    if (event.shiftKey) {
      if (active === first || !this.dialogRef?.nativeElement.contains(active)) {
        event.preventDefault();
        last.focus();
      }
    } else if (active === last) {
      event.preventDefault();
      first.focus();
    }
  }

  switchTab(tab: 'generate' | 'upload'): void {
    this.activeTab.set(tab);
    this.errorMessage.set('');
    this.genErrors.set({});
    this.uploadErrors.set({});
  }

  onBackdropClick(e: MouseEvent): void {
    if ((e.target as HTMLElement).classList.contains('modal-backdrop')) {
      this.close.emit();
    }
  }

  onFileSelected(event: Event): void {
    const target = event.target as HTMLInputElement;
    if (target.files && target.files.length > 0) {
      const f = target.files[0];
      const lower = f.name.toLowerCase();
      if (!lower.endsWith('.jks') && !lower.endsWith('.keystore')) {
        this.selectedFile = null;
        this.uploadErrors.update((e) => ({ ...e, file: 'Only .jks and .keystore files are supported.' }));
        return;
      }
      this.selectedFile = f;
      this.uploadErrors.update((e) => ({ ...e, file: undefined }));
    }
  }

  onGenerate(): void {
    const errs: { alias?: string; storePassword?: string; keyPassword?: string; commonName?: string } = {};
    if (!this.genForm.alias.trim()) errs.alias = 'Key alias is required.';
    if (!this.genForm.store_password || this.genForm.store_password.length < 6) {
      errs.storePassword = 'Password must be at least 6 characters.';
    }
    if (this.genForm.key_password && this.genForm.key_password.length < 6) {
      errs.keyPassword = 'Key password must be at least 6 characters.';
    }
    if (!this.genForm.common_name.trim()) errs.commonName = 'Common name is required.';

    this.genErrors.set(errs);
    if (Object.keys(errs).length > 0) return;

    this.errorMessage.set('');
    this.isSubmitting.set(true);

    this.api.generateKeystore(this.genForm).subscribe({
      next: (details) => {
        this.isSubmitting.set(false);
        this.generatedDetails.set(details);
      },
      error: (err) => {
        this.isSubmitting.set(false);
        this.errorMessage.set(err.error?.error || 'Failed to generate keystore.');
      }
    });
  }

  useGeneratedKeystore(): void {
    const details = this.generatedDetails();
    if (!details) return;

    this.keystoreSelected.emit({
      id: details.id,
      alias: details.alias,
      storePassword: this.genForm.store_password,
      keyPassword: this.genForm.key_password || this.genForm.store_password,
      source: 'generated',
      name: `Generated (${details.alias})`
    });
    this.close.emit();
  }

  onUpload(): void {
    const errs: { file?: string; alias?: string; storePassword?: string } = {};
    if (!this.selectedFile) errs.file = 'Select a .jks or .keystore file.';
    if (!this.uploadForm.alias.trim()) errs.alias = 'Key alias is required.';
    if (!this.uploadForm.storePassword) errs.storePassword = 'Keystore password is required.';

    this.uploadErrors.set(errs);
    if (Object.keys(errs).length > 0 || !this.selectedFile) return;

    this.errorMessage.set('');
    this.isSubmitting.set(true);

    this.api.uploadKeystore(this.selectedFile).subscribe({
      next: (res) => {
        this.isSubmitting.set(false);
        this.keystoreSelected.emit({
          id: res.id,
          alias: this.uploadForm.alias.trim(),
          storePassword: this.uploadForm.storePassword,
          keyPassword: this.uploadForm.keyPassword || this.uploadForm.storePassword,
          source: 'uploaded',
          name: res.filename
        });
        this.close.emit();
      },
      error: (err) => {
        this.isSubmitting.set(false);
        this.errorMessage.set(err.error?.error || 'Failed to upload keystore.');
      }
    });
  }

  private getFocusableElements(): HTMLElement[] {
    const root = this.dialogRef?.nativeElement;
    if (!root) return [];
    return Array.from(
      root.querySelectorAll<HTMLElement>(
        'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
      )
    );
  }

  private focusFirstElement(): void {
    const items = this.getFocusableElements();
    if (items.length > 0) {
      items[0].focus();
    }
  }
}
