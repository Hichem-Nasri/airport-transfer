import { Component, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { TranslateModule } from '@ngx-translate/core';
import { errorKey } from '../../core/api-error';
import { Booking, BookingService } from '../../core/booking.service';
import { LanguageService } from '../../core/language.service';
import { localName } from '../../core/localized';
import { formatMoney } from '../../core/money';
import { telUrl, whatsappUrl } from '../../core/whatsapp';
import { formatInZone } from '../../core/zoned-time';
import { FlightLinkComponent } from '../../shared/flight-link.component';
import { PayCardComponent } from '../../shared/pay-card.component';
import { StatusBadgeComponent } from '../../shared/status-badge.component';

@Component({
  selector: 'app-guest-trip',
  standalone: true,
  imports: [RouterLink, TranslateModule, StatusBadgeComponent, FlightLinkComponent, PayCardComponent],
  template: `
    <section class="mx-auto w-full max-w-2xl px-4 py-8 sm:px-6">
      <h1 class="text-2xl font-extrabold">{{ 'trip.title' | translate }}</h1>

      @if (missing()) {
        <p class="mt-6 rounded-xl bg-white px-4 py-3 text-sm font-semibold text-danger" role="alert">{{ 'trip.missing' | translate }}</p>
      }
      @if (error(); as key) {
        <p class="mt-6 rounded-xl bg-white px-4 py-3 text-sm font-semibold text-danger" role="alert">{{ key | translate }}</p>
      }

      @if (booking(); as b) {
        <article class="mt-4 rounded-2xl border border-brand-line bg-white p-5">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <p class="text-2xl font-extrabold tracking-wide" dir="ltr">{{ b.reference }}</p>
            <app-status-badge [status]="b.status" />
          </div>
          <p class="mt-4 flex flex-wrap items-center gap-x-2 text-lg font-semibold">
            <span>{{ from(b) }}</span>
            <span aria-hidden="true" class="text-brand rtl:rotate-180">→</span>
            <span>{{ to(b) }}</span>
          </p>
          <p class="text-muted">{{ when(b) }}</p>
          <dl class="mt-4 grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
            <dt class="text-muted">{{ 'booking.fields.address' | translate }}</dt>
            <dd class="font-semibold">{{ b.address }}</dd>
            <dt class="text-muted">{{ 'booking.fields.passengers' | translate }}</dt>
            <dd class="font-semibold">{{ b.passengers }} · {{ vehicle(b) }}</dd>
            @if (b.flightNumber) {
              <dt class="text-muted">{{ 'booking.fields.flightNumber' | translate }}</dt>
              <dd class="font-semibold"><span dir="ltr">{{ b.flightNumber }}</span><app-flight-link [flight]="b.flightNumber" /></dd>
            }
            <dt class="text-muted">{{ 'receipt.total' | translate }}</dt>
            <dd class="font-semibold">{{ money(b) }}</dd>
          </dl>
        </article>

        @if (b.driver; as d) {
          <section class="mt-4 rounded-2xl border border-brand-line bg-white p-5">
            <h2 class="text-sm font-semibold text-muted">{{ 'bookings.driverTitle' | translate }}</h2>
            <p class="mt-1 text-lg font-extrabold">{{ d.fullName }}</p>
            <div class="mt-3 flex flex-wrap gap-2">
              @if (whatsapp(d.phone); as link) {
                <a class="btn-primary" [href]="link" target="_blank" rel="noopener noreferrer">{{ 'bookings.whatsapp' | translate }}</a>
              }
              @if (tel(d.phone); as link) {
                <a class="btn-secondary" [href]="link">{{ 'bookings.callDriver' | translate }}</a>
              }
            </div>
          </section>
        }

        <app-pay-card [booking]="b" [token]="token" [returned]="returnedFromPayment" (refresh)="reload()" />

        @if (b.cancellableByCustomer) {
          <p class="mt-4 text-sm text-muted">{{ 'bookings.freeUntil' | translate: { date: until(b) } }}</p>
          @if (!confirming()) {
            <button type="button" class="btn-secondary mt-2" (click)="confirming.set(true)">{{ 'bookings.cancel' | translate }}</button>
          } @else {
            <div class="mt-3 rounded-xl bg-brand-soft p-3" role="alertdialog" [attr.aria-label]="'bookings.cancelConfirm' | translate">
              <p class="text-sm font-semibold">{{ 'bookings.cancelConfirm' | translate }}</p>
              <div class="mt-2 flex gap-2">
                <button type="button" class="btn-primary" [disabled]="busy()" (click)="cancel(b)">{{ 'bookings.cancelYes' | translate }}</button>
                <button type="button" class="btn-secondary" (click)="confirming.set(false)">{{ 'bookings.cancelNo' | translate }}</button>
              </div>
            </div>
          }
        } @else if (b.cancellable) {
          <p class="mt-4 text-sm font-semibold">{{ 'bookings.cancelClosed' | translate }}</p>
        }
      }

      <p class="mt-8"><a routerLink="/" class="font-semibold text-brand hover:underline">‹ {{ 'trip.back' | translate }}</a></p>
    </section>
  `
})
export class GuestTripComponent {
  private readonly route = inject(ActivatedRoute);
  private readonly service = inject(BookingService);
  private readonly lang = inject(LanguageService);

  private readonly reference = this.route.snapshot.queryParamMap.get('ref') ?? '';
  readonly token = this.route.snapshot.queryParamMap.get('token') ?? '';
  readonly returnedFromPayment = this.route.snapshot.queryParamMap.get('paid') === '1';

  readonly missing = signal(!this.reference || !this.token);
  readonly booking = signal<Booking | null>(null);
  readonly error = signal<string | null>(null);
  readonly confirming = signal(false);
  readonly busy = signal(false);

  constructor() {
    if (!this.missing()) {
      this.service.trip(this.reference, this.token).subscribe({
        next: (b) => this.booking.set(b),
        error: (e: unknown) => this.error.set(errorKey(e))
      });
    }
  }

  reload(): void {
    this.service.trip(this.reference, this.token).subscribe({ next: (b) => this.booking.set(b) });
  }

  cancel(b: Booking): void {
    this.busy.set(true);
    this.error.set(null);
    this.service.cancelTrip(b.reference, this.token).subscribe({
      next: (updated) => {
        this.booking.set(updated);
        this.busy.set(false);
        this.confirming.set(false);
      },
      error: (e: unknown) => {
        this.busy.set(false);
        this.confirming.set(false);
        this.error.set(errorKey(e));
      }
    });
  }

  whatsapp(phone: string | null): string | null {
    return whatsappUrl(phone);
  }

  tel(phone: string | null): string | null {
    return telUrl(phone);
  }

  from(b: Booking): string {
    return b.direction === 'AIRPORT_TO_ADDRESS' ? this.airport(b) : localName(b.zone, this.lang.current());
  }

  to(b: Booking): string {
    return b.direction === 'AIRPORT_TO_ADDRESS' ? localName(b.zone, this.lang.current()) : this.airport(b);
  }

  vehicle(b: Booking): string {
    return localName(b.vehicleType, this.lang.current());
  }

  when(b: Booking): string {
    return formatInZone(b.pickupAt, this.lang.current(), b.airport.timeZone);
  }

  until(b: Booking): string {
    return formatInZone(b.freeCancellationUntil, this.lang.current(), b.airport.timeZone);
  }

  money(b: Booking): string {
    return formatMoney(b.amount, b.currency, this.lang.current());
  }

  private airport(b: Booking): string {
    return `${b.airport.iataCode} — ${localName(b.airport, this.lang.current())}${b.terminal ? ' · ' + b.terminal : ''}`;
  }
}
