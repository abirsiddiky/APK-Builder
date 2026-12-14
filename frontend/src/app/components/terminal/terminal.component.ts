import {
  Component,
  ElementRef,
  ViewChild,
  AfterViewInit,
  OnDestroy,
  HostListener,
  effect,
  signal,
  inject
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { Terminal } from '@xterm/xterm';
import { FitAddon } from '@xterm/addon-fit';
import { ApiService } from '../../services/api.service';
import { ThemeService } from '../../services/theme.service';

@Component({
  selector: 'app-terminal',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="terminal-shell" [class.fullscreen]="isFullscreen()" role="region" aria-label="Build log terminal">
      <!-- Utilitarian Console Titlebar (no fake traffic-light dots) -->
      <div class="terminal-bar">
        <div class="bar-title mono">
          <span class="prompt-glyph" aria-hidden="true">$</span>
          <span>build&#64;vps: ~/project</span>
        </div>

        <div class="bar-actions">
          <button
            type="button"
            class="tool-btn"
            (click)="copyLogs()"
            [attr.aria-label]="copied() ? 'Log copied to clipboard' : 'Copy log'"
            [title]="copied() ? 'Copied' : 'Copy full log'"
          >
            @if (copied()) {
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" aria-hidden="true">
                <polyline points="20 6 9 17 4 12"></polyline>
              </svg>
              <span class="tool-label">Copied</span>
            } @else {
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" aria-hidden="true">
                <rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect>
                <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path>
              </svg>
              <span class="tool-label">Copy</span>
            }
          </button>

          <button
            type="button"
            class="tool-btn"
            (click)="clearTerminal()"
            aria-label="Clear terminal display"
            title="Clear display"
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" aria-hidden="true">
              <polyline points="3 6 5 6 21 6"></polyline>
              <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
            </svg>
            <span class="tool-label">Clear</span>
          </button>

          <button
            type="button"
            class="tool-btn"
            (click)="downloadLogs()"
            aria-label="Download build log as text file"
            title="Download log (.txt)"
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" aria-hidden="true">
              <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path>
              <polyline points="7 10 12 15 17 10"></polyline>
              <line x1="12" y1="15" x2="12" y2="3"></line>
            </svg>
            <span class="tool-label">Download</span>
          </button>

          <button
            type="button"
            class="tool-btn"
            (click)="toggleFullscreen()"
            [attr.aria-label]="isFullscreen() ? 'Exit fullscreen terminal' : 'Expand terminal fullscreen'"
            [title]="isFullscreen() ? 'Exit fullscreen (Esc)' : 'Fullscreen'"
          >
            @if (isFullscreen()) {
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" aria-hidden="true">
                <polyline points="4 14 10 14 10 20"></polyline>
                <polyline points="20 10 14 10 14 4"></polyline>
                <line x1="14" y1="10" x2="21" y2="3"></line>
                <line x1="3" y1="21" x2="10" y2="14"></line>
              </svg>
            } @else {
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" aria-hidden="true">
                <polyline points="15 3 21 3 21 9"></polyline>
                <polyline points="9 21 3 21 3 15"></polyline>
                <line x1="21" y1="3" x2="14" y2="10"></line>
                <line x1="3" y1="21" x2="10" y2="14"></line>
              </svg>
            }
          </button>
        </div>
      </div>

      <!-- Terminal Body -->
      <div class="terminal-viewport">
        <div #terminalContainer class="xterm-host"></div>

        @if (!hasOutput()) {
          <div class="empty-overlay mono">Waiting for build stream…</div>
        }

        @if (isScrolledUp()) {
          <button
            type="button"
            class="jump-btn"
            (click)="scrollToBottom()"
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" aria-hidden="true">
              <line x1="12" y1="5" x2="12" y2="19"></line>
              <polyline points="19 12 12 19 5 12"></polyline>
            </svg>
            <span>Jump to bottom</span>
          </button>
        }
      </div>
    </div>
  `,
  styles: [`
    .terminal-shell {
      color-scheme: dark;
      background: var(--bg-terminal);
      border: 1px solid var(--border-strong);
      border-radius: var(--radius-md);
      display: flex;
      flex-direction: column;
      height: 480px;
      min-height: 280px;
      resize: vertical;
      overflow: hidden;
      position: relative;
    }

    .terminal-shell ::-webkit-scrollbar-track {
      background: var(--bg-terminal);
    }

    .terminal-shell ::-webkit-scrollbar-thumb {
      background: #363a44;
    }

    .terminal-shell.fullscreen {
      position: fixed;
      inset: var(--space-3);
      height: calc(100vh - 24px) !important;
      z-index: var(--z-fullscreen);
      resize: none;
      box-shadow: 0 0 0 9999px rgba(8, 9, 11, 0.85);
    }

    .terminal-bar {
      min-height: 40px;
      background: var(--bg-terminal-bar);
      border-bottom: 1px solid #262930;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: var(--space-2);
      padding: 0 var(--space-3);
      user-select: none;
    }

    .bar-title {
      display: flex;
      align-items: center;
      gap: var(--space-2);
      font-size: var(--text-xs);
      color: #d4d7de;
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .prompt-glyph {
      color: #f97316;
      font-weight: 600;
    }

    .bar-actions {
      display: flex;
      align-items: center;
      gap: var(--space-1);
      flex-shrink: 0;
    }

    .tool-btn {
      height: 30px;
      padding: 0 var(--space-2);
      border-radius: var(--radius-sm);
      color: #c5cad4;
      font-size: var(--text-xs);
      border: 1px solid transparent;
      gap: 6px;
    }

    .tool-btn:hover {
      background: #23262c;
      color: #f1f2f4;
      border-color: #363a44;
    }

    .terminal-viewport {
      flex: 1;
      position: relative;
      background: var(--bg-terminal);
      padding: var(--space-3);
      overflow: hidden;
    }

    .xterm-host {
      width: 100%;
      height: 100%;
    }

    .empty-overlay {
      position: absolute;
      top: var(--space-4);
      left: var(--space-4);
      font-size: var(--text-xs);
      color: #7c828f;
      pointer-events: none;
    }

    .jump-btn {
      position: absolute;
      bottom: var(--space-4);
      right: var(--space-4);
      height: 36px;
      padding: 0 var(--space-3);
      background: var(--accent);
      color: var(--accent-ink);
      font-weight: 600;
      font-size: var(--text-xs);
      border-radius: var(--radius-sm);
      z-index: 10;
    }

    .jump-btn:hover {
      background: var(--accent-hover);
    }

    @media (max-width: 640px) {
      .terminal-shell {
        height: 360px;
        resize: none;
      }

      .terminal-bar {
        padding: 0 var(--space-2);
      }

      .tool-btn {
        min-width: 40px;
        height: 40px;
        padding: 0;
      }

      .tool-label {
        display: none;
      }

      .terminal-viewport {
        padding: var(--space-2) var(--space-1) var(--space-2) var(--space-2);
      }
    }
  `]
})
export class TerminalComponent implements AfterViewInit, OnDestroy {
  private readonly api = inject(ApiService);
  private readonly themeService = inject(ThemeService);

  @ViewChild('terminalContainer') containerRef!: ElementRef<HTMLDivElement>;

  private terminal?: Terminal;
  private fitAddon!: FitAddon;
  private eventSource: EventSource | null = null;
  private resizeObserver: ResizeObserver | null = null;

  isFullscreen = signal(false);
  isScrolledUp = signal(false);
  copied = signal(false);
  hasOutput = signal(false);
  rawLogLines: string[] = [];

  constructor() {
    effect(() => {
      const mode = this.themeService.theme();
      if (this.terminal) {
        const bg = mode === 'light' ? '#16181d' : '#0a0b0d';
        this.terminal.options.theme = { ...this.terminal.options.theme, background: bg };
      }
    });
  }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    if (this.isFullscreen()) {
      this.toggleFullscreen();
    }
  }

  ngAfterViewInit(): void {
    this.initTerminal();
    this.connectSSE();
  }

  ngOnDestroy(): void {
    if (this.eventSource) {
      this.eventSource.close();
      this.eventSource = null;
    }
    if (this.resizeObserver) {
      this.resizeObserver.disconnect();
    }
    if (this.terminal) {
      this.terminal.dispose();
    }
  }

  private initTerminal(): void {
    const isNarrow = typeof window !== 'undefined' && window.innerWidth < 480;
    const termBg = this.themeService.theme() === 'light' ? '#16181d' : '#0a0b0d';
    this.terminal = new Terminal({
      cursorBlink: false,
      convertEol: true,
      fontFamily: '"IBM Plex Mono", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
      fontSize: isNarrow ? 11.5 : 13,
      lineHeight: 1.4,
      scrollback: 5000,
      theme: {
        background: termBg,
        foreground: '#e5e7eb',
        cursor: '#f97316',
        selectionBackground: 'rgba(249, 115, 22, 0.28)',
        black: '#1f2329',
        red: '#f87171',
        green: '#34d399',
        yellow: '#fbbf24',
        blue: '#60a5fa',
        magenta: '#c084fc',
        cyan: '#22d3ee',
        white: '#f1f2f4',
        brightBlack: '#7c828f',
        brightRed: '#fca5a5',
        brightGreen: '#6ee7b7',
        brightYellow: '#fcd34d',
        brightBlue: '#93c5fd',
        brightMagenta: '#d8b4fe',
        brightCyan: '#67e8f9',
        brightWhite: '#ffffff'
      }
    });

    this.fitAddon = new FitAddon();
    this.terminal.loadAddon(this.fitAddon);
    this.terminal.open(this.containerRef.nativeElement);

    setTimeout(() => this.fitAddon.fit(), 80);

    this.resizeObserver = new ResizeObserver(() => {
      this.fitAddon.fit();
    });
    this.resizeObserver.observe(this.containerRef.nativeElement);

    this.terminal.onScroll(() => {
      const buffer = this.terminal!.buffer.active;
      const isBottom = buffer.viewportY >= buffer.baseY;
      this.isScrolledUp.set(!isBottom);
    });
  }

  private connectSSE(): void {
    const sseUrl = this.api.getLogStreamUrl();
    this.eventSource = new EventSource(sseUrl);

    this.eventSource.addEventListener('init', (e: MessageEvent) => {
      try {
        const history: string[] = JSON.parse(e.data);
        if (Array.isArray(history) && history.length > 0) {
          this.hasOutput.set(true);
          this.rawLogLines = [...history];
          for (const line of history) {
            this.terminal?.writeln(line);
          }
          if (!this.isScrolledUp()) {
            this.terminal?.scrollToBottom();
          }
        }
      } catch (err) {
        console.error('Error parsing init logs', err);
      }
    });

    this.eventSource.addEventListener('log', (e: MessageEvent) => {
      try {
        const line: string = JSON.parse(e.data);
        this.hasOutput.set(true);
        this.rawLogLines.push(line);
        this.terminal?.writeln(line);

        if (!this.isScrolledUp()) {
          this.terminal?.scrollToBottom();
        }
      } catch (err) {
        console.error('Error parsing log event', err);
      }
    });

    this.eventSource.onerror = () => {
      // Browser EventSource handles automatic reconnect
    };
  }

  scrollToBottom(): void {
    this.terminal?.scrollToBottom();
    this.isScrolledUp.set(false);
  }

  clearTerminal(): void {
    this.terminal?.clear();
    this.isScrolledUp.set(false);
  }

  toggleFullscreen(): void {
    this.isFullscreen.update((v) => !v);
    setTimeout(() => this.fitAddon.fit(), 120);
  }

  copyLogs(): void {
    const text = this.rawLogLines.join('\n');
    navigator.clipboard.writeText(text).then(() => {
      this.copied.set(true);
      setTimeout(() => this.copied.set(false), 2000);
    });
  }

  downloadLogs(): void {
    const text = this.rawLogLines.join('\n');
    const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `build-log-${new Date().toISOString().replace(/[:.]/g, '-')}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  }
}
