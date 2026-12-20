import { Component, model } from '@angular/core';
import { TranslateModule } from '@ngx-translate/core';
import { Direction } from '../core/booking.service';

@Component({
  selector: 'app-direction-swap',
  standalone: true,
  imports: [TranslateModule],
  template: `
    <div class="flex items-center justify-between gap-3 rounded-2xl border border-brand-line bg-white px-4 py-2">
      <span class="font-semibold" aria-live="polite">{{ 'booking.direction.' + direction() | translate }}</span>
      <button type="button" class="btn-secondary w-11 px-0 text-xl" [attr.aria-label]="'booking.swap' | translate" (click)="swap()">⇅</button>
    </div>
  `
})
export class DirectionSwapComponent {
  readonly direction = model<Direction>('AIRPORT_TO_ADDRESS');

  swap(): void {
    this.direction.set(this.direction() === 'AIRPORT_TO_ADDRESS' ? 'ADDRESS_TO_AIRPORT' : 'AIRPORT_TO_ADDRESS');
  }
}
