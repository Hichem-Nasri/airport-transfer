import { Component, model, signal } from '@angular/core';
import { TranslateModule } from '@ngx-translate/core';

interface Size {
  key: string;
  max: number;
}

@Component({
  selector: 'app-luggage-picker',
  standalone: true,
  imports: [TranslateModule],
  template: `
    <button type="button" class="field-input flex w-full items-center justify-between text-start"
            aria-haspopup="dialog" (click)="show()">
      <span class="font-semibold">{{ 'booking.bags.summary' | translate: { count: total() } }}</span>
      <span aria-hidden="true">▾</span>
    </button>
    @if (open()) {
      <div class="fixed inset-0 z-40 flex items-center justify-center bg-ink/50 p-4" (click)="open.set(false)">
        <div class="w-full max-w-md rounded-2xl bg-white p-5 shadow-2xl" role="dialog" aria-modal="true"
             [attr.aria-label]="'booking.bags.title' | translate" (click)="$event.stopPropagation()">
          <div class="flex items-center justify-between">
            <h2 class="text-lg font-extrabold">{{ 'booking.bags.title' | translate }}</h2>
            <button type="button" class="btn-secondary w-11 px-0 text-xl" [attr.aria-label]="'booking.bags.close' | translate"
                    (click)="open.set(false)">×</button>
          </div>
          <div class="mt-3 divide-y divide-brand-line">
            @for (s of sizes; track s.key) {
              <div class="flex items-center justify-between gap-3 py-3">
                <div>
                  <p class="font-semibold">{{ 'booking.bags.' + s.key | translate }}</p>
                  <p class="text-xs text-muted">{{ 'booking.bags.' + s.key + 'Hint' | translate }} · {{ 'booking.bags.max' | translate: { n: s.max } }}</p>
                </div>
                <div class="flex items-center gap-2">
                  <button type="button" class="btn-secondary w-11 px-0 text-xl" (click)="change(s, -1)"
                          [attr.aria-label]="'booking.fewer' | translate" [disabled]="draft()[s.key] <= 0">−</button>
                  <span class="w-8 text-center text-lg font-extrabold" aria-live="polite">{{ draft()[s.key] }}</span>
                  <button type="button" class="btn-secondary w-11 px-0 text-xl" (click)="change(s, 1)"
                          [attr.aria-label]="'booking.more' | translate" [disabled]="draft()[s.key] >= s.max">+</button>
                </div>
              </div>
            }
          </div>
          <button type="button" class="btn-primary mt-3 w-full" (click)="confirm()">{{ 'booking.bags.done' | translate }}</button>
        </div>
      </div>
    }
  `
})
export class LuggagePickerComponent {
  readonly total = model(0);
  readonly open = signal(false);
  readonly sizes: Size[] = [
    { key: 'cabin', max: 4 },
    { key: 'small', max: 3 },
    { key: 'medium', max: 3 },
    { key: 'large', max: 2 }
  ];
  readonly draft = signal<Record<string, number>>({ cabin: 0, small: 0, medium: 0, large: 0 });

  show(): void {
    const current = this.draft();
    const sum = Object.values(current).reduce((a, b) => a + b, 0);
    if (sum !== this.total()) {
      this.draft.set({ cabin: 0, small: Math.min(3, this.total()), medium: Math.max(0, Math.min(3, this.total() - 3)), large: 0 });
    }
    this.open.set(true);
  }

  change(size: Size, delta: number): void {
    const value = Math.min(size.max, Math.max(0, this.draft()[size.key] + delta));
    this.draft.set({ ...this.draft(), [size.key]: value });
  }

  confirm(): void {
    this.total.set(Object.values(this.draft()).reduce((a, b) => a + b, 0));
    this.open.set(false);
  }
}
