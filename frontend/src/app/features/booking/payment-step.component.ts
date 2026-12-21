import { Component, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { TranslateModule } from '@ngx-translate/core';
import { catchError, of, switchMap } from 'rxjs';
import { errorKey } from '../../core/api-error';
import { AuthService } from '../../core/auth.service';
import { BookingQuote, BookingService, CreateBookingRequest, FREE_CANCELLATION_HOURS, PaymentMethod } from '../../core/booking.service';
import { CurrencyService } from '../../core/currency.service';
import { LanguageService } from '../../core/language.service';
import { formatMoney } from '../../core/money';
import { redirectToPayment } from '../../shared/pay-card.component';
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
  imports: [ReactiveFormsModule, TranslateModule, StickyBarComponent, RouteSummaryComponent],
  template: `
    <div class="space-y-6 pb-28">
      <app-route-summary />

      <fieldset>
        <legend class="field-label">{{ 'booking.fields.paymentMethod' | translate }}</legend>
        <div class="mt-2 space-y-2">
          <label class="flex min-h-11 items-center gap-3 rounded-xl border bg-white px-4 font-semibold"
                 [class.border-2]="method() === 'CASH'" [class.border-brand]="method() === 'CASH'" [class.border-brand-line]="method() !== 'CASH'">
            <input type="radio" class="h-5 w-5 accent-brand" name="payment" value="CASH" [checked]="method() === 'CASH'" (change)="method.set('CASH')" />
            {{ 'booking.payment.CASH' | translate }}
          </label>
          @if (cardAvailable()) {
            <label class="flex min-h-11 items-center gap-3 rounded-xl border bg-white px-4 font-semibold"
                   [class.border-2]="method() === 'CARD'" [class.border-brand]="method() === 'CARD'" [class.border-brand-line]="method() !== 'CARD'">
              <input type="radio" class="h-5 w-5 accent-brand" name="payment" value="CARD" [checked]="method() === 'CARD'" (change)="method.set('CARD')" />
              {{ 'booking.payment.CARD' | translate }}
            </label>
            @if (method() === 'CARD') {
              <p class="text-sm text-muted">{{ 'booking.payment.cardNote' | translate }}</p>
            }
          } @else {
            <label class="flex min-h-11 items-center gap-3 rounded-xl border border-brand-line bg-white px-4 text-muted opacity-60">
              <input type="radio" class="h-5 w-5" disabled name="payment" value="CARD" />
              {{ 'booking.payment.CARD' | translate }} — {{ 'booking.payment.soon' | translate }}
            </label>
          }
        </div>
      </fieldset>

      @if (!auth.isLoggedIn()) {
        <form [formGroup]="guestForm" novalidate class="space-y-4" (ngSubmit)="submit()">
          <h2 class="text-lg font-extrabold">{{ 'booking.guest.title' | translate }}</h2>
          <p class="text-sm text-muted">{{ 'booking.guest.note' | translate }}</p>
          <div class="grid gap-3 sm:grid-cols-2">
            <div>
              <label class="field-label" for="g-first">{{ 'booking.guest.firstName' | translate }}</label>
              <input id="g-first" class="field-input" autocomplete="given-name" formControlName="firstName"
                     [attr.aria-invalid]="invalid('firstName')" />
            </div>
            <div>
              <label class="field-label" for="g-last">{{ 'booking.guest.lastName' | translate }}</label>
              <input id="g-last" class="field-input" autocomplete="family-name" formControlName="lastName"
                     [attr.aria-invalid]="invalid('lastName')" />
            </div>
            <div>
              <label class="field-label" for="g-email">{{ 'booking.guest.email' | translate }}</label>
              <input id="g-email" type="email" class="field-input" dir="ltr" autocomplete="email" formControlName="email"
                     [attr.aria-invalid]="invalid('email')" />
            </div>
            <div>
              <label class="field-label" for="g-phone">{{ 'booking.guest.phone' | translate }}</label>
              <input id="g-phone" type="tel" class="field-input" dir="ltr" autocomplete="tel" placeholder="+33 6 12 34 56 78"
                     formControlName="phone" [attr.aria-invalid]="invalid('phone')" />
            </div>
          </div>
          @if (guestForm.touched && guestForm.invalid) {
            <p class="field-error" role="alert">{{ 'validation.required' | translate }}</p>
          }
          <p class="text-sm">
            {{ 'booking.guest.haveAccount' | translate }}
            <button type="button" class="font-semibold text-brand hover:underline" (click)="loginInstead()">{{ 'booking.guest.login' | translate }}</button>
          </p>
        </form>
      }

      <p class="text-sm text-muted">{{ 'bookings.policy' | translate: { hours: freeCancellationHours } }}</p>

      @if (error(); as key) {
        <p class="rounded-xl bg-white px-4 py-3 text-sm font-semibold text-danger" role="alert">{{ key | translate }}</p>
      }

      <button type="button" class="font-semibold text-brand hover:underline" (click)="draft.go(3)">
        ← {{ 'booking.back' | translate }}
      </button>

      <app-sticky-bar
        [label]="(method() === 'CARD' ? 'payment.card.pay' : 'booking.confirm') | translate"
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
  readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly fb = inject(FormBuilder).nonNullable;
  readonly draft = inject(BookingDraftService);
  readonly freeCancellationHours = FREE_CANCELLATION_HOURS;

  readonly guestForm = this.fb.group({
    firstName: ['', [Validators.required, Validators.maxLength(60)]],
    lastName: ['', [Validators.required, Validators.maxLength(60)]],
    email: ['', [Validators.required, Validators.email, Validators.maxLength(254)]],
    phone: ['', [Validators.required, Validators.pattern(/^[0-9+()\-. ]{6,20}$/)]]
  });

  readonly method = signal<PaymentMethod>('CASH');
  readonly cardAvailable = signal(false);
  readonly quote = signal<BookingQuote | null>(null);
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);

  constructor() {
    this.bookings.paymentMethods().pipe(catchError(() => of([] as PaymentMethod[])), takeUntilDestroyed())
      .subscribe((methods) => this.cardAvailable.set(methods.includes('CARD')));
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

  invalid(name: 'firstName' | 'lastName' | 'email' | 'phone'): boolean {
    const c = this.guestForm.controls[name];
    return c.touched && c.invalid;
  }

  loginInstead(): void {
    const raw = this.draft.details();
    if (raw) {
      this.draft.persist(raw);
    }
    void this.router.navigate(['/login'], { queryParams: { returnUrl: '/book' } });
  }

  private submitAsGuest(booking: CreateBookingRequest): void {
    this.guestForm.markAllAsTouched();
    if (this.guestForm.invalid || this.loading()) {
      return;
    }
    const v = this.guestForm.getRawValue();
    this.loading.set(true);
    this.error.set(null);
    this.bookings
      .createAsGuest({
        fullName: `${v.firstName.trim()} ${v.lastName.trim()}`,
        email: v.email.trim(),
        phone: v.phone.trim(),
        booking
      })
      .subscribe({
        next: (result) => {
          this.draft.guestTokens.set(Object.fromEntries(result.bookings.map((b) => [b.booking.reference, b.accessToken])));
          this.draft.created.set({ groupId: result.groupId, bookings: result.bookings.map((b) => b.booking) });
          const first = result.bookings[0];
          if (first && booking.paymentMethod === 'CARD') {
            this.bookings.checkoutTrip(first.booking.reference, first.accessToken).subscribe({
              next: (session) => redirectToPayment(session.url),
              error: () => this.loading.set(false)
            });
          }
        },
        error: (e: unknown) => {
          this.error.set(errorKey(e));
          this.loading.set(false);
        }
      });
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
      paymentMethod: this.method(),
      flightNumber: v.flightNumber.trim(),
      ...(v.notes.trim() ? { notes: v.notes.trim() } : {}),
      ...(trip.returnPickupAt ? { returnPickupAt: trip.returnPickupAt } : {}),
      ...(trip.returnPickupAt && v.returnFlightNumber.trim() ? { returnFlightNumber: v.returnFlightNumber.trim() } : {})
    };
    if (!this.auth.isLoggedIn()) {
      this.submitAsGuest(request);
      return;
    }
    this.loading.set(true);
    this.error.set(null);
    this.bookings.create(request).subscribe({
      next: (created) => {
        this.draft.created.set(created);
        if (request.paymentMethod === 'CARD' && created.bookings[0]) {
          this.bookings.checkout(created.bookings[0].id).subscribe({
            next: (session) => redirectToPayment(session.url),
            error: () => this.loading.set(false)
          });
        }
      },
      error: (e: unknown) => {
        this.error.set(errorKey(e));
        this.loading.set(false);
      }
    });
  }
}
