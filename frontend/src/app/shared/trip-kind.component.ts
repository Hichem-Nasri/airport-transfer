import { Component, input, model } from '@angular/core';
import { TranslateModule } from '@ngx-translate/core';

export type TripKind = 'OUTBOUND' | 'RETURN' | 'ROUND';

@Component({
  selector: 'app-trip-kind',
  standalone: true,
  imports: [TranslateModule],
  template: `
    <div role="group" [attr.aria-label]="'booking.tripKind' | translate"
         class="grid gap-2 rounded-2xl border border-brand-line bg-white p-1.5"
         [style.grid-template-columns]="'repeat(' + kinds().length + ', minmax(0, 1fr))'">
      @for (k of kinds(); track k) {
        <button type="button" class="min-h-11 rounded-xl px-3 text-sm font-semibold"
                [class.bg-brand]="kind() === k" [class.text-white]="kind() === k"
                [attr.aria-pressed]="kind() === k" (click)="kind.set(k)">
          {{ 'booking.kind.' + k | translate }}
        </button>
      }
    </div>
  `
})
export class TripKindComponent {
  readonly kinds = input<TripKind[]>(['OUTBOUND', 'RETURN', 'ROUND']);
  readonly kind = model<TripKind>('OUTBOUND');
}
