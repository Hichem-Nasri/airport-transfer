import { Component, computed, inject, input } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { toSignal } from '@angular/core/rxjs-interop';
import { NgTemplateOutlet } from '@angular/common';
import { TranslateModule } from '@ngx-translate/core';
import { Airport, CatalogService, ZoneWithAreas } from '../../core/catalog.service';
import { LanguageService } from '../../core/language.service';
import { localName } from '../../core/localized';
import { formatInZone } from '../../core/zoned-time';
import { BookingDraftService } from './booking-draft.service';

/** Recap of the trip chosen in step 1, shown above steps 2 and 3. */
@Component({
  selector: 'app-route-summary',
  standalone: true,
  imports: [FormsModule, NgTemplateOutlet, TranslateModule],
  template: `
    @if (view(); as v) {
      <section class="rounded-2xl border border-brand-line bg-white p-4" [attr.aria-label]="'booking.summary.title' | translate">
        <dl class="space-y-3">
          <div>
            <dt class="text-xs font-semibold uppercase tracking-wide text-muted">{{ 'booking.summary.from' | translate }}</dt>
            <dd class="font-extrabold">{{ v.from }}</dd>
            @if (editTerminal() && v.airportIsFrom && v.terminals.length > 0) {
              <ng-container *ngTemplateOutlet="picker" />
            }
          </div>
          <div>
            <dt class="text-xs font-semibold uppercase tracking-wide text-muted">{{ 'booking.summary.to' | translate }}</dt>
            <dd class="font-extrabold">{{ v.to }}</dd>
            @if (editTerminal() && !v.airportIsFrom && v.terminals.length > 0) {
              <ng-container *ngTemplateOutlet="picker" />
            }
          </div>
        </dl>
        <ng-template #picker>
          <label class="sr-only" for="recap-terminal">{{ 'booking.fields.terminal' | translate }}</label>
          <select id="recap-terminal" name="recap-terminal" class="field-input mt-2" [ngModel]="v.terminal"
                  (ngModelChange)="setTerminal($any($event))">
            <option value="">{{ 'booking.summary.selectTerminal' | translate }}</option>
            @for (t of v.terminals; track t) {
              <option [value]="t">{{ t }}</option>
            }
          </select>
        </ng-template>
        <p class="mt-1 text-sm text-muted">
          {{ v.when }} · {{ 'booking.passengersCount' | translate: { count: v.passengers } }}
        </p>
        @if (v.back) {
          <p class="mt-1 text-sm text-muted">{{ 'booking.returnOn' | translate }} {{ v.back }}</p>
        }
      </section>
    }
  `
})
export class RouteSummaryComponent {
  readonly editTerminal = input(false);

  private readonly draft = inject(BookingDraftService);
  private readonly lang = inject(LanguageService);
  private readonly catalog = inject(CatalogService);
  private readonly airports = toSignal(this.catalog.airports(), { initialValue: [] as Airport[] });
  private readonly zones = toSignal(this.catalog.zones(), { initialValue: [] as ZoneWithAreas[] });

  readonly view = computed(() => {
    const trip = this.draft.trip();
    if (!trip) {
      return null;
    }
    const lang = this.lang.current();
    const airport = this.airports().find((a) => a.id === trip.airportId);
    const area = this.zones().flatMap((z) => z.areas).find((a) => a.id === trip.areaId);
    const terminals = airport?.terminals ? airport.terminals.split(',').map((t) => t.trim()).filter((t) => t.length > 0) : [];
    const showTerminalInLabel = !this.editTerminal() || terminals.length === 0;
    const airportLabel = airport
      ? `${airport.iataCode} · ${localName(airport, lang)}${trip.terminal && showTerminalInLabel ? ' · ' + trip.terminal : ''}`
      : '';
    const areaLabel = area ? localName(area, lang) : '';
    const toAirport = trip.direction === 'ADDRESS_TO_AIRPORT';
    return {
      from: toAirport ? areaLabel : airportLabel,
      to: toAirport ? airportLabel : areaLabel,
      when: formatInZone(trip.pickupAt, lang, trip.timeZone),
      back: trip.returnPickupAt ? formatInZone(trip.returnPickupAt, lang, trip.timeZone) : null,
      passengers: trip.passengers,
      airportIsFrom: !toAirport,
      terminals,
      terminal: trip.terminal ?? ''
    };
  });

  setTerminal(terminal: string): void {
    const trip = this.draft.trip();
    if (trip) {
      this.draft.trip.set({ ...trip, terminal: terminal || undefined });
    }
  }
}
