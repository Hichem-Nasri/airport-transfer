import { Component, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { TranslateModule } from '@ngx-translate/core';
import { catchError, of, switchMap } from 'rxjs';
import { errorKey } from '../../core/api-error';
import { AuthService } from '../../core/auth.service';
import { BookingQuote, BookingService, CreateBookingRequest, FREE_CANCELLATION_HOURS } from '../../core/booking.service';
import { CurrencyService } from '../../core/currency.service';
import { LanguageService } from '../../core/language.service';
import { formatMoney } from '../../core/money';
import { StickyBarComponent } from '../../shared/sticky-bar.component';
import { BookingDraftService } from './booking-draft.service';
import { RouteSummaryComponent } from './route-summary.component';

interface Details {
  address: string;
  flightNumber: string;
  returnFlightNumber: string;
  luggageCount: number;
  notes: string;
}

@Component({
  selector: 'app-payment-step',
  standalone: true,
  imports: [TranslateModule, StickyBarComponent, RouteSummaryComponent],
  template: `
    <div class="space-y-6 pb-28">
      <app-route-summary />

      <fieldset>
        <legend class="field-label">{{ 'booking.fields.paymentMethod' | translate }}</legend>
        <div class="mt-2 space-y-2">
          <label class="flex min-h-11 items-center gap-3 rounded-xl border-2 border-brand bg-white px-4 font-semibold">
            <input type="radio" class="h-5 w-5 accent-brand" checked name="payment" value="CASH" />
            {{ 'booking.payment.CASH' | translate }}
          </label>
          <label class="flex min-h-11 items-center gap-3 rounded-xl border border-brand-line bg-white px-4 text-muted opacity-60">
            <input type="radio" class="h-5 w-5" disabled name="payment" value="CARD" />
            {{ 'booking.payment.CARD' | translate }} — {{ 'booking.payment.soon' | translate }}
          </label>
        </div>
      </fieldset>

      <p class="text-sm text-muted">{{ 'bookings.policy' | translate: { hours: freeCancellationHours } }}</p>

      @if (error(); as key) {
        <p class="rounded-xl bg-white px-4 py-3 text-sm font-semibold text-danger" role="alert">{{ key | translate }}</p>
      }

      <button type="button" class="font-semibold text-brand hover:underline" (click)="draft.go(3)">
        ← {{ 'booking.back' | translate }}
      </button>

      <app-sticky-bar
        [label]="'booking.confirm' | translate"
        [totalLabel]="quote() ? ('booking.total' | translate) : ''"
        [total]="quote() ? money(quote()!) : ''"
        [disabled]="loading()"
        (action)="submit()" />
    </div>
  `
})
export class PaymentStepComponent {
  private readonly bookings = inject(BookingService);
  private readonly currency = inject(CurrencyService);
  private readonly lang = inject(LanguageService);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  readonly draft = inject(BookingDraftService);
  readonly freeCancellationHours = FREE_CANCELLATION_HOURS;

  readonly quote = signal<BookingQuote | null>(null);
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);

  constructor() {
    toObservable(this.currency.current)
      .pipe(
        switchMap((currency) => {
          const trip = this.draft.trip();
          const vehicleTypeId = this.draft.vehicleTypeId();
          if (!trip || vehicleTypeId === null) {
            return of(null);
          }
          return this.bookings
            .quote({ airportId: trip.airportId, zoneId: trip.zoneId, vehicleTypeId, currency, roundTrip: trip.roundTrip })
            .pipe(catchError(() => of(null)));
        }),
        takeUntilDestroyed()
      )
      .subscribe((q) => this.quote.set(q));
  }

  money(q: BookingQuote): string {
    return formatMoney(q.totalAmount, q.leg.currency, this.lang.current());
  }

  submit(): void {
    const trip = this.draft.trip();
    const vehicleTypeId = this.draft.vehicleTypeId();
    const raw = this.draft.details();
    if (!trip || vehicleTypeId === null || !raw || this.loading()) {
      return;
    }
    const v = raw as unknown as Details;
    const request: CreateBookingRequest = {
      airportId: trip.airportId,
      direction: trip.direction,
      zoneId: trip.zoneId,
      address: v.address.trim(),
      pickupAt: trip.pickupAt,
      passengers: trip.passengers,
      luggageCount: v.luggageCount,
      vehicleTypeId,
      terminal: trip.terminal || undefined,
      currency: this.currency.current(),
      paymentMethod: 'CASH',
      flightNumber: v.flightNumber.trim(),
      ...(v.notes.trim() ? { notes: v.notes.trim() } : {}),
      ...(trip.returnPickupAt ? { returnPickupAt: trip.returnPickupAt } : {}),
      ...(trip.returnPickupAt && v.returnFlightNumber.trim() ? { returnFlightNumber: v.returnFlightNumber.trim() } : {})
    };
    if (!this.auth.isLoggedIn()) {
      this.draft.persist(raw);
      void this.router.navigate(['/register'], { queryParams: { returnUrl: '/book' } });
      return;
    }
    this.loading.set(true);
    this.error.set(null);
    this.bookings.create(request).subscribe({
      next: (created) => this.draft.created.set(created),
      error: (e: unknown) => {
        this.error.set(errorKey(e));
        this.loading.set(false);
      }
    });
  }
}
