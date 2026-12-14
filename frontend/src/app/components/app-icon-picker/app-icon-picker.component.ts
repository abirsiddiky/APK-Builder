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
    <div class="icon-block">
      <div class="icon-header">
        <div class="icon-title-group">
          <span class="icon-title">App icon</span>
          <span class="opt-label">Optional</span>
        </div>

        <label class="check-label">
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
        <div class="icon-error" role="alert" aria-live="polite" data-testid="icon-error">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" aria-hidden="true">
            <circle cx="12" cy="12" r="10"></circle>
            <line x1="12" y1="8" x2="12" y2="12"></line>
            <line x1="12" y1="16" x2="12.01" y2="16"></line>
          </svg>
          <span>{{ errorMessage() }}</span>
        </div>
      }

      <!-- Mobile opens gallery/file picker (no capture attribute) -->
      <input
        #fileInput
        type="file"
        class="sr-only-input"
        accept="image/png,image/jpeg,image/webp,.png,.jpg,.jpeg,.webp"
        (change)="onFileSelected($event)"
        data-testid="icon-file-input"
      />

      @if (!previewUrl()) {
        <button
          type="button"
          class="drop-zone"
          [class.drag-over]="isDragging()"
          [class.is-muted]="keepOriginal()"
          (click)="openFilePicker()"
          (dragover)="onDragOver($event)"
          (dragleave)="onDragLeave($event)"
          (drop)="onDrop($event)"
          data-testid="icon-drop-zone"
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" aria-hidden="true">
            <rect x="3" y="3" width="18" height="18" rx="2" ry="2"></rect>
            <circle cx="8.5" cy="8.5" r="1.5"></circle>
            <polyline points="21 15 16 10 5 21"></polyline>
          </svg>
          <span class="drop-text">
            <strong>Select or drop an image</strong>
            <span>PNG, JPG, or WebP · max 5&nbsp;MB · min 512×512 (1024×1024 ideal)</span>
          </span>
        </button>
      } @else {
        <div class="preview-shell" [class.is-disabled]="keepOriginal()">
          <!-- File Info & Actions -->
          <div class="meta-bar">
            <div class="meta-text">
              <div class="meta-title-row">
                <strong class="file-name mono" [title]="fileName()" data-testid="icon-filename">{{ fileName() }}</strong>
                @if (isUploading()) {
                  <span class="state-tag state-uploading">Validating…</span>
                } @else if (uploadedId()) {
                  <span class="state-tag state-ready status-pill ready">Ready</span>
                }
              </div>
              <div class="meta-specs mono tabular" data-testid="icon-meta">
                <span>{{ imageWidth() }} × {{ imageHeight() }} px</span>
                <span aria-hidden="true">·</span>
                <span>{{ formattedSize() }}</span>
                @if (isNonSquare()) {
                  <span aria-hidden="true">·</span>
                  <span class="non-square-note">Non-square</span>
                }
              </div>
            </div>

            <div class="meta-actions">
              <button
                type="button"
                class="btn-util"
                (click)="openFilePicker()"
                [disabled]="isUploading()"
              >
                Replace
              </button>
              <button
                type="button"
                class="btn-danger-ghost"
                (click)="removeLogo()"
                [disabled]="isUploading()"
                data-testid="remove-logo-btn"
              >
                Remove selected logo
              </button>
            </div>
          </div>

          @if (isUploading()) {
            <span class="inline-progress" role="progressbar" aria-label="Uploading and validating icon"></span>
          }

          <!-- Android Launcher Masks -->
          <div class="masks-wrap">
            <span class="sub-label">Launcher mask previews</span>
            <div class="masks-grid" data-testid="icon-preview-masks">
              <div class="mask-cell">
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
                      width="44"
                      height="44"
                      alt="Circle launcher icon preview"
                      [class.fit-contain]="useFitCanvas()"
                    />
                  </div>
                </div>
                <span class="mask-caption">Circle</span>
              </div>

              <div class="mask-cell">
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
                      width="44"
                      height="44"
                      alt="Squircle launcher icon preview"
                      [class.fit-contain]="useFitCanvas()"
                    />
                  </div>
                </div>
                <span class="mask-caption">Squircle</span>
              </div>

              <div class="mask-cell">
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
                      width="44"
                      height="44"
                      alt="Square launcher icon preview"
                      [class.fit-contain]="useFitCanvas()"
                    />
                  </div>
                </div>
                <span class="mask-caption">Square</span>
              </div>
            </div>
          </div>

          <!-- Non-square Crop/Fit Control -->
          @if (isNonSquare()) {
            <div class="control-group" data-testid="nonsquare-controls">
              <span class="sub-label">Non-square framing</span>
              <div class="seg-inline">
                <button
                  type="button"
                  class="seg-item"
                  [class.active]="cropMode() === 'crop'"
                  (click)="setCropMode('crop')"
                >
                  Crop to center
                </button>
                <button
                  type="button"
                  class="seg-item"
                  [class.active]="cropMode() === 'fit'"
                  (click)="setCropMode('fit')"
                >
                  Fit with background color
                </button>
              </div>

              @if (cropMode() === 'fit') {
                <div class="color-row">
                  <label class="color-label" for="fit-bg-color">Fit fill color</label>
                  <div class="color-inputs">
                    <input
                      id="fit-bg-color"
                      type="color"
                      class="color-native"
                      [value]="fitBgColor()"
                      (input)="onFitBgColorChange($event)"
                    />
                    <input
                      type="text"
                      class="hex-field mono"
                      [value]="fitBgColor()"
                      (change)="onFitBgHexInput($event)"
                      maxlength="7"
                      spellcheck="false"
                      aria-label="Fit background hex color"
                    />
                  </div>
                </div>
              }
            </div>
          }

          <!-- Adaptive Background Color -->
          <div class="control-group">
            <label class="sub-label" for="adaptive-bg-color">Adaptive icon background color</label>
            <div class="color-row">
              <div class="color-inputs">
                <input
                  id="adaptive-bg-color"
                  type="color"
                  class="color-native"
                  [value]="bgColor()"
                  (input)="onBgColorChange($event)"
                  data-testid="adaptive-bg-color-input"
                />
                <input
                  type="text"
                  class="hex-field mono"
                  [value]="bgColor()"
                  (change)="onBgHexInput($event)"
                  maxlength="7"
                  spellcheck="false"
                  aria-label="Adaptive icon background hex color"
                />
              </div>

              <div class="swatch-list" role="group" aria-label="Preset background colors">
                @for (swatch of presetColors; track swatch) {
                  <button
                    type="button"
                    class="swatch-btn"
                    [style.background-color]="swatch"
                    [class.active]="bgColor().toUpperCase() === swatch"
                    [attr.aria-label]="'Use background color ' + swatch"
                    [title]="'Use ' + swatch"
                    (click)="setBgColor(swatch)"
                  ></button>
                }
              </div>
            </div>
          </div>

          <!-- Fallback Checkbox -->
          <div class="fallback-bar">
            <label class="check-label">
              <input
                type="checkbox"
                [checked]="fallbackToOriginal()"
                (change)="onFallbackToggle($event)"
                data-testid="icon-fallback-checkbox"
              />
              <span>Fall back to original project icon if injection fails</span>
            </label>
          </div>
        </div>
      }
    </div>
  `,
  styles: [`
    .icon-block {
      display: flex;
      flex-direction: column;
      gap: var(--space-3);
      padding-top: var(--space-4);
      border-top: 1px solid var(--border-subtle);
    }

    .icon-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: var(--space-3);
      flex-wrap: wrap;
    }

    .icon-title-group {
      display: flex;
      align-items: center;
      gap: var(--space-2);
    }

    .icon-title {
      font-size: var(--text-sm);
      font-weight: 500;
      color: var(--text-primary);
    }

    .opt-label {
      font-size: var(--text-xs);
      color: var(--text-muted);
    }

    .check-label {
      display: inline-flex;
      align-items: center;
      gap: var(--space-2);
      font-size: var(--text-xs);
      color: var(--text-secondary);
      cursor: pointer;
      user-select: none;
      min-height: 32px;
    }

    .check-label input[type='checkbox'] {
      width: 16px;
      height: 16px;
      padding: 0;
      margin: 0;
      accent-color: var(--accent);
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
      gap: var(--space-2);
      padding: var(--space-3);
      background: var(--sem-error-bg);
      border: 1px solid var(--sem-error-border);
      border-left: 3px solid var(--sem-error);
      border-radius: var(--radius-sm);
      color: var(--sem-error-text);
      font-size: var(--text-xs);
      line-height: var(--leading-snug);
    }

    .icon-error svg {
      flex-shrink: 0;
      color: var(--sem-error);
      margin-top: 1px;
    }

    .drop-zone {
      width: 100%;
      padding: var(--space-4);
      background: var(--bg-subtle);
      border: 1px dashed var(--border-strong);
      border-radius: var(--radius-sm);
      display: flex;
      align-items: center;
      justify-content: flex-start;
      gap: var(--space-3);
      text-align: left;
      color: var(--text-secondary);
      min-height: 68px;
    }

    .drop-zone:hover,
    .drop-zone.drag-over {
      border-color: var(--accent);
      background: var(--accent-subtle);
      color: var(--text-primary);
    }

    .drop-zone.is-muted {
      opacity: 0.88;
    }

    .drop-zone svg {
      flex-shrink: 0;
      color: var(--text-muted);
    }

    .drop-text {
      display: flex;
      flex-direction: column;
      gap: 2px;
      min-width: 0;
    }

    .drop-text strong {
      font-size: var(--text-sm);
      font-weight: 500;
      color: var(--text-primary);
    }

    .drop-text span {
      font-size: var(--text-xs);
      color: var(--text-muted);
    }

    .preview-shell {
      background: var(--bg-subtle);
      border: 1px solid var(--border-subtle);
      border-radius: var(--radius-sm);
      padding: var(--space-4);
      display: flex;
      flex-direction: column;
      gap: var(--space-4);
    }

    .preview-shell.is-disabled {
      opacity: 0.55;
    }

    .meta-bar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: var(--space-3);
      padding-bottom: var(--space-3);
      border-bottom: 1px solid var(--border-subtle);
      flex-wrap: wrap;
    }

    .meta-text {
      display: flex;
      flex-direction: column;
      gap: 4px;
      min-width: 0;
      flex: 1;
    }

    .meta-title-row {
      display: flex;
      align-items: center;
      gap: var(--space-2);
      min-width: 0;
    }

    .file-name {
      font-size: var(--text-sm);
      font-weight: 500;
      color: var(--text-primary);
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .state-tag {
      font-size: var(--text-xs);
      font-weight: 500;
      padding: 1px 6px;
      border-radius: var(--radius-xs);
      flex-shrink: 0;
    }

    .state-uploading {
      background: var(--sem-warning-bg);
      border: 1px solid var(--sem-warning-border);
      color: var(--sem-warning-text);
    }

    .state-ready {
      background: var(--sem-success-bg);
      border: 1px solid var(--sem-success-border);
      color: var(--sem-success-text);
    }

    .meta-specs {
      display: flex;
      align-items: center;
      gap: var(--space-2);
      font-size: var(--text-xs);
      color: var(--text-muted);
      flex-wrap: wrap;
    }

    .non-square-note {
      color: var(--sem-warning-text);
      font-weight: 500;
    }

    .meta-actions {
      display: flex;
      align-items: center;
      gap: var(--space-2);
      flex-shrink: 0;
    }

    .btn-util,
    .btn-danger-ghost {
      height: 36px;
      padding: 0 var(--space-3);
      border-radius: var(--radius-sm);
      font-size: var(--text-xs);
      white-space: nowrap;
    }

    .btn-util {
      background: var(--bg-surface);
      border: 1px solid var(--border-strong);
      color: var(--text-primary);
    }

    .btn-util:hover:not(:disabled) {
      background: var(--bg-hover);
    }

    .btn-danger-ghost {
      background: var(--bg-surface);
      border: 1px solid var(--sem-error-border);
      color: var(--sem-error-text);
    }

    .btn-danger-ghost:hover:not(:disabled) {
      background: var(--sem-error-bg);
    }

    .sub-label {
      display: block;
      font-size: var(--text-xs);
      font-weight: 500;
      color: var(--text-secondary);
      margin-bottom: var(--space-2);
    }

    .masks-grid {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: var(--space-3);
    }

    .mask-cell {
      background: var(--bg-hover);
      border: 1px solid var(--border-subtle);
      border-radius: var(--radius-sm);
      padding: var(--space-4) var(--space-2) var(--space-3);
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: var(--space-2);
    }

    .mask-frame {
      width: 64px;
      height: 64px;
      display: flex;
      align-items: center;
      justify-content: center;
      overflow: hidden;
      border: 1px solid var(--border-strong);
    }

    /* Literal Android launcher shape previews */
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

    .mask-caption {
      font-size: var(--text-xs);
      color: var(--text-muted);
    }

    .control-group {
      display: flex;
      flex-direction: column;
    }

    .seg-inline {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: var(--space-2);
      margin-bottom: var(--space-3);
    }

    .seg-item {
      min-height: 40px;
      padding: 0 var(--space-3);
      background: var(--bg-surface);
      border: 1px solid var(--border-strong);
      border-radius: var(--radius-sm);
      font-size: var(--text-xs);
      color: var(--text-secondary);
    }

    .seg-item:hover {
      color: var(--text-primary);
      background: var(--bg-hover);
    }

    .seg-item.active {
      border-color: var(--accent);
      background: var(--accent-subtle);
      color: var(--text-primary);
    }

    .color-row {
      display: flex;
      align-items: center;
      justify-content: flex-start;
      gap: var(--space-4);
      flex-wrap: wrap;
    }

    .color-label {
      font-size: var(--text-xs);
      color: var(--text-secondary);
    }

    .color-inputs {
      display: flex;
      align-items: center;
      gap: var(--space-2);
    }

    .color-native {
      width: 38px;
      height: 36px;
      padding: 0;
      border-radius: var(--radius-sm);
      border: 1px solid var(--border-strong);
      background: transparent;
      cursor: pointer;
      flex-shrink: 0;
      overflow: hidden;
    }

    .color-native::-webkit-color-swatch-wrapper {
      padding: 0;
    }

    .color-native::-webkit-color-swatch {
      border: none;
      border-radius: 3px;
    }

    .color-native::-moz-color-swatch {
      border: none;
    }

    .hex-field {
      width: 96px;
      height: 36px;
      padding: 0 var(--space-2);
      font-size: var(--text-xs);
      text-transform: uppercase;
      background: var(--bg-surface);
    }

    .swatch-list {
      display: flex;
      align-items: center;
      gap: var(--space-2);
    }

    .swatch-btn {
      width: 26px;
      height: 26px;
      border-radius: var(--radius-xs);
      border: 1px solid var(--border-strong);
      padding: 0;
    }

    .swatch-btn.active {
      outline: 2px solid var(--accent);
      outline-offset: 2px;
    }

    .fallback-bar {
      padding-top: var(--space-3);
      border-top: 1px solid var(--border-subtle);
    }

    @media (max-width: 640px) {
      .icon-header {
        flex-direction: column;
        align-items: flex-start;
        gap: var(--space-2);
      }

      .preview-shell {
        padding: var(--space-3);
      }

      .meta-bar {
        flex-direction: column;
        align-items: stretch;
      }

      .meta-actions {
        width: 100%;
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: var(--space-2);
      }

      .btn-util,
      .btn-danger-ghost {
        height: var(--touch-min);
        width: 100%;
        padding: 0 var(--space-2);
      }

      .check-label {
        min-height: var(--touch-min);
      }

      .swatch-btn {
        width: 36px;
        height: 36px;
      }

      .swatch-list {
        gap: var(--space-2);
      }

      .masks-grid {
        gap: var(--space-2);
      }

      .mask-cell {
        padding: var(--space-3) var(--space-1) var(--space-2);
      }

      .mask-frame {
        width: 56px;
        height: 56px;
      }

      .seg-inline {
        grid-template-columns: 1fr;
      }

      .seg-item {
        min-height: var(--touch-min);
      }

      .color-native,
      .hex-field {
        height: var(--touch-min);
      }
    }
  `]
})
export class AppIconPickerComponent implements OnDestroy {
  private readonly api = inject(ApiService);

  @ViewChild('fileInput') fileInputRef?: ElementRef<HTMLInputElement>;

  readonly selectionChange = output<CustomIconSelection>();

  readonly presetColors = ['#FFFFFF', '#111318', '#0F172A', '#C2410C', '#15803D'];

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

    if (file.size === 0) {
      this.errorMessage.set('Selected file is empty.');
      return;
    }
    if (file.size > MAX_ICON_BYTES) {
      const mb = (file.size / (1024 * 1024)).toFixed(2);
      this.errorMessage.set(`File is too large (${mb} MB). Maximum allowed size is 5 MB.`);
      return;
    }

    const allowedMimes = new Set(['image/png', 'image/jpeg', 'image/webp']);
    const lowerName = file.name.toLowerCase();
    const hasAllowedExt =
      lowerName.endsWith('.png') ||
      lowerName.endsWith('.jpg') ||
      lowerName.endsWith('.jpeg') ||
      lowerName.endsWith('.webp');

    if (file.type && !allowedMimes.has(file.type) && !hasAllowedExt) {
      this.errorMessage.set('Unsupported file type. Select a PNG, JPG, or WebP image.');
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

      const isPng =
        b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47 &&
        b[4] === 0x0d && b[5] === 0x0a && b[6] === 0x1a && b[7] === 0x0a;
      if (isPng) return true;

      const isJpeg = b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff;
      if (isJpeg) return true;

      return (
        b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 &&
        b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50
      );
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
