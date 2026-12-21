import { Component, ElementRef, HostListener, computed, inject, input, model, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TranslateModule } from '@ngx-translate/core';
import { Airport } from '../core/catalog.service';
import { LanguageService } from '../core/language.service';
import { localName } from '../core/localized';

const ENDPOINT = 'https://api-adresse.data.gouv.fr/search/';
const MIN_CHARS = 3;
const DELAY_MS = 300;

interface AddressFeature {
  properties: { label: string };
}

interface Suggestion {
  key: string;
  label: string;
  airportId: number | null;
}

function plain(value: string): string {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

@Component({
  selector: 'app-place-input',
  standalone: true,
  imports: [FormsModule, TranslateModule],
  template: `
    <div class="relative">
      <label class="field-label" [for]="inputId()">{{ label() }}</label>
      <input [id]="inputId()" [name]="inputId()" type="text" maxlength="500" class="field-input" autocomplete="off"
             role="combobox" aria-autocomplete="list" [attr.aria-expanded]="open()" [attr.aria-controls]="inputId() + '-list'"
             [attr.aria-invalid]="invalid()" [attr.aria-activedescendant]="active() >= 0 ? inputId() + '-opt-' + active() : null"
             [placeholder]="'booking.place.placeholder' | translate" [ngModel]="text()"
             (ngModelChange)="onType($event)" (focus)="onFocus()" (keydown)="onKey($event)" />
      @if (open()) {
        <ul [id]="inputId() + '-list'" role="listbox" class="absolute z-30 mt-1 max-h-64 w-full overflow-auto rounded-xl border border-brand-line bg-white shadow-lg">
          @for (s of suggestions(); track s.key; let i = $index) {
            <li [id]="inputId() + '-opt-' + i" role="option" [attr.aria-selected]="active() === i"
                class="flex min-h-11 cursor-pointer items-center gap-2 px-4 py-2 text-sm font-semibold hover:bg-brand-soft"
                [class.bg-brand-soft]="active() === i" (mousedown)="$event.preventDefault(); pick(s)">
              @if (s.airportId !== null) {
                <span aria-hidden="true">✈</span>
              }
              <span>{{ s.label }}</span>
            </li>
          }
        </ul>
      }
    </div>
  `
})
export class PlaceInputComponent {
  private readonly host = inject(ElementRef<HTMLElement>);
  private readonly lang = inject(LanguageService);

  readonly inputId = input.required<string>();
  readonly label = input.required<string>();
  readonly airports = input.required<Airport[]>();
  readonly invalid = input(false);
  readonly text = model('');
  readonly airportId = model<number | null>(null);

  readonly open = signal(false);
  readonly active = signal(-1);
  private readonly addresses = signal<string[]>([]);
  private readonly query = signal('');

  readonly suggestions = computed<Suggestion[]>(() => {
    const q = plain(this.query().trim());
    const places = this.airports()
      .filter((a) => q.length === 0 || plain(`${a.iataCode} ${localName(a, this.lang.current())}`).includes(q))
      .map((a) => ({ key: 'a' + a.id, label: `${a.iataCode} — ${localName(a, this.lang.current())}`, airportId: a.id }));
    const found = this.addresses().map((label) => ({ key: 'd' + label, label, airportId: null }));
    return [...places, ...found];
  });

  private timer: ReturnType<typeof setTimeout> | null = null;
  private pending: AbortController | null = null;

  onFocus(): void {
    this.query.set(this.airportId() === null ? this.text() : '');
    this.open.set(this.suggestions().length > 0);
  }

  onType(value: string): void {
    this.text.set(value);
    this.airportId.set(null);
    this.query.set(value);
    this.addresses.set([]);
    this.active.set(-1);
    if (this.timer) {
      clearTimeout(this.timer);
    }
    const trimmed = value.trim();
    this.open.set(this.suggestions().length > 0);
    if (trimmed.length >= MIN_CHARS) {
      this.timer = setTimeout(() => void this.search(trimmed), DELAY_MS);
    }
  }

  onKey(event: KeyboardEvent): void {
    const count = this.suggestions().length;
    if (event.key === 'Escape') {
      this.close();
    } else if (this.open() && count > 0 && event.key === 'ArrowDown') {
      event.preventDefault();
      this.active.set((this.active() + 1) % count);
    } else if (this.open() && count > 0 && event.key === 'ArrowUp') {
      event.preventDefault();
      this.active.set((this.active() - 1 + count) % count);
    } else if (this.open() && event.key === 'Enter' && this.active() >= 0) {
      event.preventDefault();
      this.pick(this.suggestions()[this.active()]);
    }
  }

  pick(s: Suggestion): void {
    this.text.set(s.label);
    this.airportId.set(s.airportId);
    this.close();
  }

  @HostListener('document:click', ['$event'])
  onDocumentClick(event: Event): void {
    if (!this.host.nativeElement.contains(event.target)) {
      this.close();
    }
  }

  private close(): void {
    this.open.set(false);
    this.active.set(-1);
    this.pending?.abort();
  }

  private async search(query: string): Promise<void> {
    this.pending?.abort();
    this.pending = new AbortController();
    try {
      const url = `${ENDPOINT}?q=${encodeURIComponent(query)}&limit=5&autocomplete=1&lat=48.85&lon=2.35`;
      const response = await fetch(url, { signal: this.pending.signal });
      if (!response.ok) {
        return;
      }
      const body = (await response.json()) as { features?: AddressFeature[] };
      this.addresses.set((body.features ?? []).map((f) => f.properties.label));
      this.open.set(this.suggestions().length > 0);
    } catch {
      this.addresses.set([]);
    }
  }
}
