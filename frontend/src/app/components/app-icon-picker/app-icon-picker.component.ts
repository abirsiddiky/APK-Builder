import { Component, ElementRef, OnDestroy, ViewChild, computed, inject, output, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../../services/api.service';
import { CustomIconSelection } from '../../models/types';

const MAX_ICON_BYTES = 5 * 1024 * 1024;
const MIN_DIMENSION = 512;
const MAX_DIMENSION = 4096;

@Component({
  selector: 'app-icon-picker',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="icon-section">
      <div class="section-header">
        <div class="section-title-row">
          <span class="section-title">App icon</span>
          <span class="badge-subtle">Optional</span>
        </div>

        <label class="checkbox-row keep-original-toggle">
          <input
            type="checkbox"
            [checked]="keepOriginal()"
            (change)="onKeepOriginalToggle($event)"
            data-testid="keep-original-checkbox"
          />
          <span>Keep the original icon from the project</span>
        </label>
      </div>

      @if (errorMessage()) {
        <div class="icon-error" role="alert" data-testid="icon-error">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <circle cx="12" cy="12" r="10"></circle>
            <line x1="12" y1="8" x2="12" y2="12"></line>
            <line x1="12" y1="16" x2="12.01" y2="16"></line>
          </svg>
          <span>{{ errorMessage() }}</span>
        </div>
      }

      <!-- Hidden file input (no capture attribute so mobile opens gallery/file picker) -->
      <input
        #fileInput
        type="file"
        class="sr-only-input"
        accept="image/png,image/jpeg,image/webp,.png,.jpg,.jpeg,.webp"
        (change)="onFileSelected($event)"
        data-testid="icon-file-input"
      />

      <!-- Drop Zone (shown when no file selected yet) -->
      @if (!previewUrl()) {
        <div
          class="drop-zone"
          [class.drag-over]="isDragging()"
          [class.dimmed]="keepOriginal()"
          (click)="openFilePicker()"
          (dragover)="onDragOver($event)"
          (dragleave)="onDragLeave($event)"
          (drop)="onDrop($event)"
          role="button"
          tabindex="0"
          (keydown.enter)="openFilePicker()"
          (keydown.space)="$event.preventDefault(); openFilePicker()"
          data-testid="icon-drop-zone"
        >
          <div class="drop-icon">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <rect x="3" y="3" width="18" height="18" rx="4" ry="4"></rect>
              <circle cx="8.5" cy="8.5" r="1.5"></circle>
              <polyline points="21 15 16 10 5 21"></polyline>
            </svg>
          </div>
          <div class="drop-copy">
            <strong>Drop a custom logo here or tap to browse</strong>
            <span>PNG, JPG, or WebP · Max 5 MB · Min 512×512 (1024×1024 ideal)</span>
          </div>
        </div>
      } @else {
        <!-- Selected Logo Preview & Controls -->
        <div class="preview-panel" [class.muted-panel]="keepOriginal()">
          <div class="file-meta-bar">
            <div class="file-meta-info">
              <div class="file-name-row">
                <strong class="file-name code-font" [title]="fileName()" data-testid="icon-filename">{{ fileName() }}</strong>
                @if (isUploading()) {
                  <span class="status-pill uploading">Validating...</span>
                } @else if (uploadedId()) {
                  <span class="status-pill ready">Ready</span>
                }
              </div>
              <div class="file-specs" data-testid="icon-meta">
                <span>{{ imageWidth() }} × {{ imageHeight() }} px</span>
                <span class="dot">·</span>
                <span>{{ formattedSize() }}</span>
                @if (isNonSquare()) {
                  <span class="dot">·</span>
                  <span class="non-square-tag">Non-square</span>
                }
              </div>
            </div>

            <div class="file-meta-actions">
              <button
                type="button"
                class="btn-change-logo"
                (click)="openFilePicker()"
                [disabled]="isUploading()"
              >
                Replace
              </button>
              <button
                type="button"
                class="btn-remove-logo"
                (click)="removeLogo()"
                [disabled]="isUploading()"
                data-testid="remove-logo-btn"
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                  <polyline points="3 6 5 6 21 6"></polyline>
                  <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
                </svg>
                <span>Remove selected logo</span>
              </button>
            </div>
          </div>

          <!-- Android Launcher Mask Live Previews -->
          <div class="masks-section">
            <span class="control-label">Android launcher previews</span>
            <div class="masks-grid" data-testid="icon-preview-masks">
              <div class="mask-card">
                <div
                  class="mask-frame mask-circle"
                  [style.background-color]="bgColor()"
                  data-testid="mask-circle"
                >
                  <div
                    class="mask-safe-zone"
                    [style.background-color]="useFitCanvas() ? fitBgColor() : 'transparent'"
                  >
                    <img
                      [src]="previewUrl()!"
                      alt="Circle launcher preview"
                      [class.fit-contain]="useFitCanvas()"
                    />
                  </div>
                </div>
                <span class="mask-name">Circle</span>
              </div>

              <div class="mask-card">
                <div
                  class="mask-frame mask-squircle"
                  [style.background-color]="bgColor()"
                  data-testid="mask-squircle"
                >
                  <div
                    class="mask-safe-zone"
                    [style.background-color]="useFitCanvas() ? fitBgColor() : 'transparent'"
                  >
                    <img
                      [src]="previewUrl()!"
                      alt="Squircle launcher preview"
                      [class.fit-contain]="useFitCanvas()"
                    />
                  </div>
                </div>
                <span class="mask-name">Squircle</span>
              </div>

              <div class="mask-card">
                <div
                  class="mask-frame mask-square"
                  [style.background-color]="bgColor()"
                  data-testid="mask-square"
                >
                  <div
                    class="mask-safe-zone"
                    [style.background-color]="useFitCanvas() ? fitBgColor() : 'transparent'"
                  >
                    <img
                      [src]="previewUrl()!"
                      alt="Square launcher preview"
                      [class.fit-contain]="useFitCanvas()"
                    />
                  </div>
                </div>
                <span class="mask-name">Square</span>
              </div>
            </div>
          </div>

          <!-- Non-square Crop / Fit Controls -->
          @if (isNonSquare()) {
            <div class="control-block" data-testid="nonsquare-controls">
              <span class="control-label">Non-square image framing</span>
              <div class="crop-toggle">
                <button
                  type="button"
                  class="crop-option"
                  [class.selected]="cropMode() === 'crop'"
                  (click)="setCropMode('crop')"
                >
                  Crop to center
                </button>
                <button
                  type="button"
                  class="crop-option"
                  [class.selected]="cropMode() === 'fit'"
                  (click)="setCropMode('fit')"
                >
                  Fit with background color
                </button>
              </div>

              @if (cropMode() === 'fit') {
                <div class="color-picker-row">
                  <label class="color-field-label" for="fit-bg-color">Fit fill color</label>
                  <div class="color-inputs">
                    <input
                      id="fit-bg-color"
                      type="color"
                      class="color-swatch-input"
                      [value]="fitBgColor()"
                      (input)="onFitBgColorChange($event)"
                    />
                    <input
                      type="text"
                      class="hex-input code-font"
                      [value]="fitBgColor()"
                      (change)="onFitBgHexInput($event)"
                      maxlength="7"
                      aria-label="Fit background hex color"
                    />
                  </div>
                </div>
              }
            </div>
          }

          <!-- Adaptive Icon Background Layer Color -->
          <div class="control-block">
            <label class="control-label" for="adaptive-bg-color">Adaptive icon background color</label>
            <div class="color-picker-row">
              <div class="color-inputs">
                <input
                  id="adaptive-bg-color"
                  type="color"
                  class="color-swatch-input"
                  [value]="bgColor()"
                  (input)="onBgColorChange($event)"
                  data-testid="adaptive-bg-color-input"
                />
                <input
                  type="text"
                  class="hex-input code-font"
                  [value]="bgColor()"
                  (change)="onBgHexInput($event)"
                  maxlength="7"
                  aria-label="Adaptive icon background hex color"
                />
              </div>

              <div class="quick-swatches">
                @for (swatch of presetColors; track swatch) {
                  <button
                    type="button"
                    class="swatch-btn"
                    [style.background-color]="swatch"
                    [class.active]="bgColor().toUpperCase() === swatch"
                    [title]="'Use ' + swatch"
                    (click)="setBgColor(swatch)"
                  ></button>
                }
              </div>
            </div>
          </div>

          <!-- Injection Failure Fallback Option -->
          <label class="checkbox-row fallback-toggle">
            <input
              type="checkbox"
              [checked]="fallbackToOriginal()"
              (change)="onFallbackToggle($event)"
              data-testid="icon-fallback-checkbox"
            />
            <span>Fall back to original project icon if injection fails</span>
          </label>
        </div>
      }
    </div>
  `,
  styles: [`
    .icon-section {
      background: var(--bg-surface-elevated);
      border: 1px solid var(--border-subtle);
      border-radius: var(--radius-md);
      padding: 16px;
      display: flex;
      flex-direction: column;
      gap: 14px;
    }

    .section-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      flex-wrap: wrap;
    }

    .section-title-row {
      display: flex;
      align-items: center;
      gap: 8px;
    }

    .section-title {
      font-size: 0.9rem;
      font-weight: 600;
      color: var(--text-main);
    }

    .badge-subtle {
      font-size: 0.7rem;
      font-weight: 600;
      padding: 2px 7px;
      border-radius: var(--radius-pill);
      background: var(--bg-surface);
      color: var(--text-muted);
      border: 1px solid var(--border-subtle);
    }

    .checkbox-row {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      font-size: 0.82rem;
      color: var(--text-muted);
      cursor: pointer;
      user-select: none;
      margin: 0;
    }

    .checkbox-row input[type="checkbox"] {
      width: 16px;
      height: 16px;
      padding: 0;
      margin: 0;
      accent-color: var(--accent-primary);
      color-scheme: dark;
      cursor: pointer;
      flex-shrink: 0;
    }

    .sr-only-input {
      position: absolute;
      width: 1px;
      height: 1px;
      padding: 0;
      margin: -1px;
      overflow: hidden;
      clip: rect(0, 0, 0, 0);
      white-space: nowrap;
      border: 0;
    }

    .icon-error {
      display: flex;
      align-items: flex-start;
      gap: 10px;
      padding: 10px 12px;
      border-radius: var(--radius-sm);
      font-size: 0.82rem;
      background: var(--status-rose-bg);
      border: 1px solid var(--status-rose-border);
      color: #fca5a5;
      line-height: 1.4;
    }

    .icon-error svg {
      flex-shrink: 0;
      margin-top: 1px;
      color: #ef4444;
    }

    .drop-zone {
      border: 1.5px dashed var(--border-muted);
      border-radius: var(--radius-md);
      background: var(--bg-surface);
      padding: 20px 16px;
      display: flex;
      align-items: center;
      gap: 14px;
      cursor: pointer;
      transition: border-color 0.15s ease, background-color 0.15s ease, opacity 0.15s ease;
    }

    .drop-zone:hover,
    .drop-zone.drag-over {
      border-color: var(--accent-primary);
      background: rgba(56, 189, 248, 0.06);
      opacity: 1;
    }

    .drop-zone.dimmed {
      opacity: 0.85;
    }

    .drop-icon {
      width: 44px;
      height: 44px;
      border-radius: var(--radius-sm);
      background: var(--accent-primary-light);
      color: var(--accent-primary);
      border: 1px solid rgba(56, 189, 248, 0.25);
      display: flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
    }

    .drop-copy {
      display: flex;
      flex-direction: column;
      gap: 3px;
      min-width: 0;
    }

    .drop-copy strong {
      font-size: 0.88rem;
      font-weight: 600;
      color: var(--text-main);
    }

    .drop-copy span {
      font-size: 0.78rem;
      color: var(--text-muted);
    }

    .preview-panel {
      background: var(--bg-surface);
      border: 1px solid var(--border-subtle);
      border-radius: var(--radius-md);
      padding: 16px;
      display: flex;
      flex-direction: column;
      gap: 16px;
      transition: opacity 0.15s ease;
    }

    .preview-panel.muted-panel {
      opacity: 0.55;
    }

    .file-meta-bar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      flex-wrap: wrap;
      padding-bottom: 12px;
      border-bottom: 1px solid var(--border-subtle);
    }

    .file-meta-info {
      display: flex;
      flex-direction: column;
      gap: 4px;
      min-width: 0;
      flex: 1;
    }

    .file-name-row {
      display: flex;
      align-items: center;
      gap: 8px;
      min-width: 0;
    }

    .file-name {
      font-size: 0.84rem;
      color: var(--text-main);
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .status-pill {
      font-size: 0.7rem;
      font-weight: 600;
      padding: 2px 7px;
      border-radius: var(--radius-pill);
      flex-shrink: 0;
    }

    .status-pill.uploading {
      background: var(--status-amber-bg);
      color: #fcd34d;
      border: 1px solid var(--status-amber-border);
    }

    .status-pill.ready {
      background: var(--status-emerald-bg);
      color: #6ee7b7;
      border: 1px solid var(--status-emerald-border);
    }

    .file-specs {
      display: flex;
      align-items: center;
      gap: 6px;
      font-size: 0.76rem;
      color: var(--text-muted);
      flex-wrap: wrap;
    }

    .non-square-tag {
      color: #fcd34d;
      font-weight: 500;
    }

    .file-meta-actions {
      display: flex;
      align-items: center;
      gap: 8px;
      flex-shrink: 0;
    }

    .btn-change-logo {
      padding: 6px 10px;
      border-radius: var(--radius-sm);
      background: var(--bg-surface-elevated);
      border: 1px solid var(--border-muted);
      color: var(--text-main);
      font-size: 0.78rem;
    }

    .btn-change-logo:hover:not(:disabled) {
      border-color: var(--accent-primary);
      color: var(--accent-primary);
    }

    .btn-remove-logo {
      padding: 6px 10px;
      border-radius: var(--radius-sm);
      background: var(--status-rose-bg);
      border: 1px solid var(--status-rose-border);
      color: #fca5a5;
      font-size: 0.78rem;
    }

    .btn-remove-logo:hover:not(:disabled) {
      background: rgba(239, 68, 68, 0.24);
    }

    .control-label {
      display: block;
      font-size: 0.78rem;
      font-weight: 600;
      color: var(--text-muted);
      margin-bottom: 8px;
    }

    .masks-grid {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 12px;
    }

    .mask-card {
      background: var(--bg-surface-elevated);
      border: 1px solid var(--border-subtle);
      border-radius: var(--radius-md);
      padding: 14px 10px 10px;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 8px;
    }

    .mask-frame {
      width: 68px;
      height: 68px;
      display: flex;
      align-items: center;
      justify-content: center;
      overflow: hidden;
      box-shadow: 0 4px 12px rgba(0, 0, 0, 0.45);
      border: 1px solid rgba(255, 255, 255, 0.08);
    }

    .mask-circle {
      border-radius: 50%;
    }

    .mask-squircle {
      border-radius: 26%;
    }

    .mask-square {
      border-radius: 8px;
    }

    .mask-safe-zone {
      width: 66%;
      height: 66%;
      display: flex;
      align-items: center;
      justify-content: center;
      overflow: hidden;
      border-radius: 4px;
    }

    .mask-safe-zone img {
      width: 100%;
      height: 100%;
      object-fit: cover;
      display: block;
    }

    .mask-safe-zone img.fit-contain {
      object-fit: contain;
    }

    .mask-name {
      font-size: 0.75rem;
      font-weight: 500;
      color: var(--text-muted);
    }

    .control-block {
      display: flex;
      flex-direction: column;
    }

    .crop-toggle {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 8px;
      margin-bottom: 10px;
    }

    .crop-option {
      padding: 8px 12px;
      border-radius: var(--radius-sm);
      background: var(--bg-surface-elevated);
      border: 1px solid var(--border-subtle);
      color: var(--text-muted);
      font-size: 0.8rem;
      font-weight: 500;
    }

    .crop-option:hover {
      border-color: var(--border-muted);
      color: var(--text-main);
    }

    .crop-option.selected {
      background: rgba(56, 189, 248, 0.1);
      border-color: var(--accent-primary);
      color: var(--text-main);
    }

    .color-picker-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      flex-wrap: wrap;
    }

    .color-field-label {
      font-size: 0.78rem;
      color: var(--text-muted);
    }

    .color-inputs {
      display: flex;
      align-items: center;
      gap: 8px;
    }

    .color-swatch-input {
      width: 38px;
      height: 34px;
      padding: 2px;
      border-radius: var(--radius-sm);
      border: 1px solid var(--border-muted);
      background: var(--bg-surface-elevated);
      cursor: pointer;
      flex-shrink: 0;
    }

    .hex-input {
      width: 96px;
      height: 34px;
      padding: 4px 10px;
      font-size: 0.82rem;
      text-transform: uppercase;
    }

    .quick-swatches {
      display: flex;
      align-items: center;
      gap: 6px;
    }

    .swatch-btn {
      width: 24px;
      height: 24px;
      border-radius: 50%;
      border: 2px solid var(--border-muted);
      padding: 0;
    }

    .swatch-btn.active {
      border-color: var(--accent-primary);
      box-shadow: 0 0 0 2px rgba(56, 189, 248, 0.3);
    }

    .fallback-toggle {
      padding-top: 8px;
      border-top: 1px solid var(--border-subtle);
    }

    @media (max-width: 600px) {
      .icon-section {
        padding: 14px 12px;
      }

      .section-header {
        flex-direction: column;
        align-items: flex-start;
        gap: 8px;
      }

      .drop-zone {
        padding: 16px 12px;
        gap: 12px;
      }

      .preview-panel {
        padding: 12px;
      }

      .file-meta-bar {
        flex-direction: column;
        align-items: stretch;
      }

      .file-meta-actions {
        width: 100%;
      }

      .btn-change-logo {
        flex: 0 0 auto;
        justify-content: center;
        height: 38px;
        padding: 0 14px;
        white-space: nowrap;
      }

      .btn-remove-logo {
        flex: 1;
        justify-content: center;
        height: 38px;
        padding: 0 10px;
        white-space: nowrap;
      }

      .masks-grid {
        gap: 8px;
      }

      .mask-card {
        padding: 10px 6px 8px;
      }

      .mask-frame {
        width: 58px;
        height: 58px;
      }

      .crop-toggle {
        grid-template-columns: 1fr;
      }
    }
  `]
})
export class AppIconPickerComponent implements OnDestroy {
  private readonly api = inject(ApiService);

  @ViewChild('fileInput') fileInputRef?: ElementRef<HTMLInputElement>;

  readonly selectionChange = output<CustomIconSelection>();

  readonly presetColors = ['#FFFFFF', '#000000', '#0F172A', '#38BDF8', '#10B981'];

  readonly keepOriginal = signal<boolean>(true);
  readonly isDragging = signal<boolean>(false);
  readonly isUploading = signal<boolean>(false);
  readonly errorMessage = signal<string>('');

  readonly previewUrl = signal<string | null>(null);
  readonly fileName = signal<string>('');
  readonly fileSize = signal<number>(0);
  readonly imageWidth = signal<number>(0);
  readonly imageHeight = signal<number>(0);
  readonly uploadedId = signal<string>('');

  readonly cropMode = signal<'crop' | 'fit'>('crop');
  readonly fitBgColor = signal<string>('#FFFFFF');
  readonly bgColor = signal<string>('#FFFFFF');
  readonly fallbackToOriginal = signal<boolean>(false);

  readonly isNonSquare = computed(() => {
    const w = this.imageWidth();
    const h = this.imageHeight();
    return w > 0 && h > 0 && w !== h;
  });

  readonly useFitCanvas = computed(() => this.isNonSquare() && this.cropMode() === 'fit');

  readonly formattedSize = computed(() => {
    const bytes = this.fileSize();
    if (bytes >= 1024 * 1024) {
      return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
    }
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  });

  ngOnDestroy(): void {
    this.revokePreview();
  }

  openFilePicker(): void {
    this.fileInputRef?.nativeElement.click();
  }

  onDragOver(event: DragEvent): void {
    event.preventDefault();
    event.stopPropagation();
    this.isDragging.set(true);
  }

  onDragLeave(event: DragEvent): void {
    event.preventDefault();
    event.stopPropagation();
    this.isDragging.set(false);
  }

  onDrop(event: DragEvent): void {
    event.preventDefault();
    event.stopPropagation();
    this.isDragging.set(false);
    const file = event.dataTransfer?.files?.[0];
    if (file) {
      void this.handleFile(file);
    }
  }

  onFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (file) {
      void this.handleFile(file);
    }
    // Reset input value so re-selecting the same file still fires change
    input.value = '';
  }

  onKeepOriginalToggle(event: Event): void {
    const checked = (event.target as HTMLInputElement).checked;
    this.keepOriginal.set(checked);
    this.emitSelection();
  }

  setCropMode(mode: 'crop' | 'fit'): void {
    this.cropMode.set(mode);
    this.emitSelection();
  }

  onFitBgColorChange(event: Event): void {
    const val = (event.target as HTMLInputElement).value.toUpperCase();
    this.fitBgColor.set(val);
    this.emitSelection();
  }

  onFitBgHexInput(event: Event): void {
    const input = event.target as HTMLInputElement;
    const normalized = this.normalizeHex(input.value);
    if (normalized) {
      this.fitBgColor.set(normalized);
      this.emitSelection();
    } else {
      input.value = this.fitBgColor();
    }
  }

  onBgColorChange(event: Event): void {
    const val = (event.target as HTMLInputElement).value.toUpperCase();
    this.bgColor.set(val);
    this.emitSelection();
  }

  onBgHexInput(event: Event): void {
    const input = event.target as HTMLInputElement;
    const normalized = this.normalizeHex(input.value);
    if (normalized) {
      this.bgColor.set(normalized);
      this.emitSelection();
    } else {
      input.value = this.bgColor();
    }
  }

  setBgColor(hex: string): void {
    this.bgColor.set(hex.toUpperCase());
    this.emitSelection();
  }

  onFallbackToggle(event: Event): void {
    const checked = (event.target as HTMLInputElement).checked;
    this.fallbackToOriginal.set(checked);
    this.emitSelection();
  }

  removeLogo(): void {
    const prevId = this.uploadedId();
    if (prevId) {
      this.api.deleteAppIcon(prevId).subscribe({ error: () => {} });
    }
    this.revokePreview();
    this.previewUrl.set(null);
    this.fileName.set('');
    this.fileSize.set(0);
    this.imageWidth.set(0);
    this.imageHeight.set(0);
    this.uploadedId.set('');
    this.errorMessage.set('');
    this.keepOriginal.set(true);
    this.cropMode.set('crop');
    this.fallbackToOriginal.set(false);
    if (this.fileInputRef?.nativeElement) {
      this.fileInputRef.nativeElement.value = '';
    }
    this.emitSelection();
  }

  private async handleFile(file: File): Promise<void> {
    this.errorMessage.set('');

    // 1. Validate file size (max 5 MB)
    if (file.size === 0) {
      this.errorMessage.set('Selected file is empty.');
      return;
    }
    if (file.size > MAX_ICON_BYTES) {
      const mb = (file.size / (1024 * 1024)).toFixed(2);
      this.errorMessage.set(`File is too large (${mb} MB). Maximum allowed size is 5 MB.`);
      return;
    }

    // 2. Validate real magic bytes + MIME type (PNG, JPG, WebP only)
    const allowedMimes = new Set(['image/png', 'image/jpeg', 'image/webp']);
    const lowerName = file.name.toLowerCase();
    const hasAllowedExt =
      lowerName.endsWith('.png') ||
      lowerName.endsWith('.jpg') ||
      lowerName.endsWith('.jpeg') ||
      lowerName.endsWith('.webp');

    if (file.type && !allowedMimes.has(file.type) && !hasAllowedExt) {
      this.errorMessage.set('Unsupported file type. Please select a PNG, JPG, or WebP image.');
      return;
    }

    const sniffed = await this.sniffMagicBytes(file);
    if (!sniffed) {
      if (hasAllowedExt) {
        this.errorMessage.set('This file is not a valid PNG, JPG, or WebP image.');
      } else {
        this.errorMessage.set('Unsupported file type. Only PNG, JPG, and WebP images are allowed.');
      }
      return;
    }

    // 3. Decode image locally to inspect pixel dimensions
    const objectUrl = URL.createObjectURL(file);
    let dims: { width: number; height: number };
    try {
      dims = await this.readImageDimensions(objectUrl);
    } catch {
      URL.revokeObjectURL(objectUrl);
      this.errorMessage.set('File is not a readable image or could not be decoded.');
      return;
    }

    if (dims.width < MIN_DIMENSION || dims.height < MIN_DIMENSION) {
      URL.revokeObjectURL(objectUrl);
      this.errorMessage.set(
        `Image is too small (${dims.width}×${dims.height}px). Minimum required size is 512×512px (1024×1024px recommended).`
      );
      return;
    }

    if (dims.width > MAX_DIMENSION || dims.height > MAX_DIMENSION) {
      URL.revokeObjectURL(objectUrl);
      this.errorMessage.set(
        `Image dimensions (${dims.width}×${dims.height}px) exceed the maximum allowed 4096×4096px.`
      );
      return;
    }

    // Replace previous preview & delete old staged server file if any
    const oldId = this.uploadedId();
    if (oldId) {
      this.api.deleteAppIcon(oldId).subscribe({ error: () => {} });
    }
    this.revokePreview();

    this.previewUrl.set(objectUrl);
    this.fileName.set(file.name);
    this.fileSize.set(file.size);
    this.imageWidth.set(dims.width);
    this.imageHeight.set(dims.height);
    this.uploadedId.set('');
    this.keepOriginal.set(false);
    this.isUploading.set(true);
    this.emitSelection();

    // 4. Upload to POST /api/build/icon for server-side validation and staging
    this.api.uploadAppIcon(file).subscribe({
      next: (res) => {
        this.isUploading.set(false);
        this.uploadedId.set(res.id);
        this.emitSelection();
      },
      error: (err) => {
        this.isUploading.set(false);
        this.revokePreview();
        this.previewUrl.set(null);
        this.fileName.set('');
        this.fileSize.set(0);
        this.imageWidth.set(0);
        this.imageHeight.set(0);
        this.uploadedId.set('');
        this.keepOriginal.set(true);
        this.errorMessage.set(err?.error?.error || 'Server rejected the uploaded image.');
        this.emitSelection();
      }
    });
  }

  private async sniffMagicBytes(file: File): Promise<boolean> {
    try {
      const buf = await file.slice(0, 12).arrayBuffer();
      const b = new Uint8Array(buf);
      if (b.length < 12) return false;

      // PNG: 89 50 4E 47 0D 0A 1A 0A
      const isPng =
        b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47 &&
        b[4] === 0x0d && b[5] === 0x0a && b[6] === 0x1a && b[7] === 0x0a;
      if (isPng) return true;

      // JPEG: FF D8 FF
      const isJpeg = b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff;
      if (isJpeg) return true;

      // WebP: RIFF....WEBP
      const isWebp =
        b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 &&
        b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50;
      return isWebp;
    } catch {
      return false;
    }
  }

  private readImageDimensions(url: string): Promise<{ width: number; height: number }> {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve({ width: img.naturalWidth, height: img.naturalHeight });
      img.onerror = () => reject(new Error('Image decode failed'));
      img.src = url;
    });
  }

  private normalizeHex(value: string): string | null {
    let s = value.trim();
    if (!s.startsWith('#')) s = '#' + s;
    if (/^#[0-9A-Fa-f]{6}$/.test(s)) return s.toUpperCase();
    if (/^#[0-9A-Fa-f]{3}$/.test(s)) {
      return ('#' + s[1] + s[1] + s[2] + s[2] + s[3] + s[3]).toUpperCase();
    }
    return null;
  }

  private revokePreview(): void {
    const current = this.previewUrl();
    if (current) {
      URL.revokeObjectURL(current);
    }
  }

  private emitSelection(): void {
    const useCustom = !this.keepOriginal() && !!this.uploadedId();
    this.selectionChange.emit({
      useCustom,
      iconId: useCustom ? this.uploadedId() : '',
      cropMode: this.cropMode(),
      fitBgColor: this.fitBgColor(),
      bgColor: this.bgColor(),
      fallbackToOriginal: this.fallbackToOriginal(),
      isUploading: this.isUploading()
    });
  }
}
