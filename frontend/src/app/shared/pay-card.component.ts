import { Component, computed, effect, inject, input, output, signal } from '@angular/core';
import { TranslateModule } from '@ngx-translate/core';
import { errorKey } from '../core/api-error';
import { Booking, BookingService } from '../core/booking.service';

/** Pay-by-card button for an unpaid card booking; the payment itself happens on the provider's hosted page. */
@Component({
  selector: 'app-pay-card',
  standalone: true,
  imports: [TranslateModule],
  template: `
    @if (visible()) {
      <section class="mt-4 rounded-2xl border border-brand-line bg-white p-5 print:hidden" aria-live="polite">
        @if (returned()) {
          <p class="text-sm font-semibold">{{ 'payment.card.confirming' | translate }}</p>
        } @else {
          <p class="text-sm text-muted">{{ 'payment.card.note' | translate }}</p>
        }
        <button type="button" class="btn-primary mt-3" [disabled]="busy()" (click)="pay()">{{ 'payment.card.pay' | translate }}</button>
        @if (error(); as key) {
          <p class="mt-2 text-sm font-semibold text-danger" role="alert">{{ key | translate }}</p>
        }
      </section>
    }
  `
})
export class PayCardComponent {
  private readonly service = inject(BookingService);

  readonly booking = input.required<Booking>();
  readonly token = input<string | null>(null);
  readonly returned = input(false);
  readonly refresh = output<void>();

  readonly busy = signal(false);
  readonly error = signal<string | null>(null);

  readonly visible = computed(() => {
    const b = this.booking();
    return b.paymentMethod === 'CARD' && b.paymentStatus === 'UNPAID' && b.status !== 'CANCELLED';
  });

  constructor() {
    effect((onCleanup) => {
      if (!this.visible() || !this.returned()) {
        return;
      }
      let ticks = 0;
      const timer = setInterval(() => {
        ticks += 1;
        if (ticks > 10) {
          clearInterval(timer);
          return;
        }
        this.refresh.emit();
      }, 3000);
      onCleanup(() => clearInterval(timer));
    });
  }

  pay(): void {
    const b = this.booking();
    const token = this.token();
    this.busy.set(true);
    this.error.set(null);
    (token ? this.service.checkoutTrip(b.reference, token) : this.service.checkout(b.id)).subscribe({
      next: (session) => redirectToPayment(session.url),
      error: (e: unknown) => {
        this.error.set(errorKey(e));
        this.busy.set(false);
      }
    });
  }
}

/** Sends the browser to the hosted payment page; only an https address is followed. */
export function redirectToPayment(url: string): void {
  try {
    if (new URL(url).protocol === 'https:') {
      window.location.assign(url);
    }
  } catch {
    return;
  }
}
