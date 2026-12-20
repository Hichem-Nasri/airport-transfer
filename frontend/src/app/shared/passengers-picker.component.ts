import { Component, input, model, signal } from '@angular/core';
import { TranslateModule } from '@ngx-translate/core';

type Kind = 'adults' | 'children' | 'babies';

@Component({
  selector: 'app-passengers-picker',
  standalone: true,
  imports: [TranslateModule],
  template: `
    <div class="relative">
      <button type="button" class="field-input flex w-full items-center justify-between text-start"
              [attr.aria-expanded]="open()" aria-haspopup="true" (click)="toggle()">
        <span class="font-semibold">{{ 'booking.pax.summary' | translate: { count: total() } }}</span>
        <span aria-hidden="true">{{ open() ? '▴' : '▾' }}</span>
      </button>
      @if (open()) {
        <div class="absolute start-0 end-0 z-20 mt-2 rounded-2xl border border-brand-line bg-white p-4 shadow-xl" role="group">
          @for (row of rows; track row.kind) {
            <div class="flex items-center justify-between gap-3 py-2">
              <div>
                <p class="font-semibold">{{ 'booking.pax.' + row.key | translate }}</p>
                <p class="text-xs text-muted">{{ 'booking.pax.' + row.key + 'Hint' | translate }}</p>
              </div>
              <div class="flex items-center gap-2">
                <button type="button" class="btn-secondary w-11 px-0 text-xl" (click)="change(row.kind, -1)"
                        [attr.aria-label]="'booking.fewer' | translate" [disabled]="!canDecrease(row.kind)">−</button>
                <span class="w-8 text-center text-lg font-extrabold" aria-live="polite">{{ count(row.kind) }}</span>
                <button type="button" class="btn-secondary w-11 px-0 text-xl" (click)="change(row.kind, 1)"
                        [attr.aria-label]="'booking.more' | translate" [disabled]="total() >= max()">+</button>
              </div>
            </div>
          }
          <button type="button" class="btn-primary mt-2 w-full" (click)="open.set(false)">{{ 'booking.pax.done' | translate }}</button>
        </div>
      }
    </div>
  `
})
export class PassengersPickerComponent {
  readonly total = model(1);
  readonly max = input(8);
  readonly open = signal(false);

  readonly rows: { kind: Kind; key: string }[] = [
    { kind: 'adults', key: 'adult' },
    { kind: 'children', key: 'child' },
    { kind: 'babies', key: 'baby' }
  ];

  private readonly counts = signal<Record<Kind, number>>({ adults: 0, children: 0, babies: 0 });
  private initialised = false;

  toggle(): void {
    this.open.update((v) => !v);
  }

  count(kind: Kind): number {
    this.sync();
    return this.counts()[kind];
  }

  canDecrease(kind: Kind): boolean {
    return this.count(kind) > 0 && this.total() > 1;
  }

  change(kind: Kind, delta: number): void {
    this.sync();
    const next = { ...this.counts(), [kind]: Math.max(0, this.counts()[kind] + delta) };
    const total = next.adults + next.children + next.babies;
    if (total < 1 || total > this.max()) {
      return;
    }
    this.counts.set(next);
    this.total.set(total);
  }

  private sync(): void {
    const c = this.counts();
    const known = c.adults + c.children + c.babies;
    if (!this.initialised || known !== this.total()) {
      this.initialised = true;
      this.counts.set({ adults: Math.max(1, this.total()), children: 0, babies: 0 });
    }
  }
}
