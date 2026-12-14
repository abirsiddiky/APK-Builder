import { Injectable, signal } from '@angular/core';

export type ThemeMode = 'dark' | 'light';

@Injectable({
  providedIn: 'root'
})
export class ThemeService {
  private readonly STORAGE_KEY = 'apk_builder_theme';
  readonly theme = signal<ThemeMode>('dark');

  constructor() {
    this.initTheme();
  }

  private initTheme(): void {
    const saved = this.readSavedTheme();
    if (saved) {
      this.applyTheme(saved, false);
    } else {
      const prefersLight =
        typeof window !== 'undefined' &&
        window.matchMedia &&
        window.matchMedia('(prefers-color-scheme: light)').matches;
      this.applyTheme(prefersLight ? 'light' : 'dark', false);
    }

    if (typeof window !== 'undefined' && window.matchMedia) {
      const mq = window.matchMedia('(prefers-color-scheme: light)');
      mq.addEventListener?.('change', (e) => {
        if (!this.readSavedTheme()) {
          this.applyTheme(e.matches ? 'light' : 'dark', false);
        }
      });
    }
  }

  toggle(): void {
    const next: ThemeMode = this.theme() === 'dark' ? 'light' : 'dark';
    this.applyTheme(next, true);
  }

  setTheme(mode: ThemeMode): void {
    this.applyTheme(mode, true);
  }

  private readSavedTheme(): ThemeMode | null {
    try {
      const val = localStorage.getItem(this.STORAGE_KEY);
      if (val === 'dark' || val === 'light') return val;
    } catch {
      // Storage may be disabled
    }
    return null;
  }

  private applyTheme(mode: ThemeMode, persist: boolean): void {
    this.theme.set(mode);
    if (typeof document !== 'undefined') {
      document.documentElement.setAttribute('data-theme', mode);
    }
    if (persist) {
      try {
        localStorage.setItem(this.STORAGE_KEY, mode);
      } catch {
        // Ignore storage errors
      }
    }
  }
}
