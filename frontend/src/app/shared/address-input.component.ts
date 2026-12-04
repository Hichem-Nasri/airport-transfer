import { Component, ElementRef, HostListener, inject, input, signal } from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { TranslateModule } from '@ngx-translate/core';

const ENDPOINT = 'https://api-adresse.data.gouv.fr/search/';
const MIN_CHARS = 3;
const DELAY_MS = 300;

interface AddressFeature {
  properties: { label: string };
}

/** Address field with suggestions from the French national address base; free text is always accepted. */
@Component({
  selector: 'app-address-input',
  standalone: true,
  imports: [ReactiveFormsModule, TranslateModule],
  template: `
    <div class="relative">
      <textarea [id]="inputId()" rows="2" class="field-input py-2" [formControl]="control()" autocomplete="off"
                role="combobox" aria-autocomplete="list" [attr.aria-expanded]="open()"
                [attr.aria-controls]="inputId() + '-list'" [attr.aria-invalid]="invalid()"
                [attr.aria-activedescendant]="active() >= 0 ? inputId() + '-opt-' + active() : null"
                (input)="onInput()" (keydown)="onKey($event)"></textarea>
      @if (open()) {
        <ul [id]="inputId() + '-list'" role="listbox" [attr.aria-label]="'booking.addressSuggestions' | translate"
            class="absolute z-20 mt-1 max-h-64 w-full overflow-auto rounded-xl border border-brand-line bg-white shadow-lg">
          @for (s of suggestions(); track s; let i = $index) {
            <li [id]="inputId() + '-opt-' + i" role="option" [attr.aria-selected]="active() === i"
                class="flex min-h-11 cursor-pointer items-center px-4 py-2 text-sm font-semibold hover:bg-brand-soft"
                [class.bg-brand-soft]="active() === i" (mousedown)="$event.preventDefault(); pick(s)">{{ s }}</li>
          }
        </ul>
      }
    </div>
  `
})
export class AddressInputComponent {
  private readonly host = inject(ElementRef<HTMLElement>);

  readonly control = input.required<FormControl<string>>();
  readonly inputId = input.required<string>();
  readonly invalid = input(false);

  readonly suggestions = signal<string[]>([]);
  readonly open = signal(false);
  readonly active = signal(-1);

  private timer: ReturnType<typeof setTimeout> | null = null;
  private pending: AbortController | null = null;

  onInput(): void {
    if (this.timer) {
      clearTimeout(this.timer);
    }
    const query = this.control().value.trim();
    if (query.length < MIN_CHARS) {
      this.close();
      return;
    }
    this.timer = setTimeout(() => void this.search(query), DELAY_MS);
  }

  onKey(event: KeyboardEvent): void {
    const count = this.suggestions().length;
    if (event.key === 'Escape') {
      this.close();
    } else if (this.open() && event.key === 'ArrowDown') {
      event.preventDefault();
      this.active.set((this.active() + 1) % count);
    } else if (this.open() && event.key === 'ArrowUp') {
      event.preventDefault();
      this.active.set((this.active() - 1 + count) % count);
    } else if (this.open() && event.key === 'Enter' && this.active() >= 0) {
      event.preventDefault();
      this.pick(this.suggestions()[this.active()]);
    }
  }

  pick(label: string): void {
    this.control().setValue(label);
    this.control().markAsDirty();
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
        this.close();
        return;
      }
      const body = (await response.json()) as { features?: AddressFeature[] };
      const labels = (body.features ?? []).map((f) => f.properties.label);
      this.suggestions.set(labels);
      this.active.set(-1);
      this.open.set(labels.length > 0);
    } catch {
      this.suggestions.set([]);
      this.open.set(false);
    }
  }
}
