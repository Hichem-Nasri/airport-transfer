import { NgTemplateOutlet } from '@angular/common';
import { Component, computed, effect, input, model, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TranslateModule } from '@ngx-translate/core';
import { Direction } from '../core/booking.service';
import { Airport } from '../core/catalog.service';
import { RouteArea } from './route-fields.component';
import { PlaceInputComponent } from './place-input.component';

interface Place {
  text: string;
  airportId: number | null;
}

@Component({
  selector: 'app-route-inputs',
  standalone: true,
  imports: [FormsModule, NgTemplateOutlet, TranslateModule, PlaceInputComponent],
  template: `
    <div class="space-y-3">
      <app-place-input [inputId]="idPrefix() + '-from'" [label]="'booking.summary.from' | translate" [airports]="airports()"
                       [invalid]="invalidAirport()" [text]="from().text" [airportId]="from().airportId"
                       (textChange)="setFrom({ text: $event, airportId: from().airportId })"
                       (airportIdChange)="setFrom({ text: from().text, airportId: $event })" />
      @if (airportSide() === 'from' && terminals().length > 0) {
        <ng-container *ngTemplateOutlet="terminalPicker" />
      }
      <div class="flex justify-center">
        <button type="button" class="btn-secondary w-11 px-0 text-xl" [attr.aria-label]="'booking.swap' | translate" (click)="swap()">⇅</button>
      </div>
      <app-place-input [inputId]="idPrefix() + '-to'" [label]="'booking.summary.to' | translate" [airports]="airports()"
                       [invalid]="invalidAirport()" [text]="to().text" [airportId]="to().airportId"
                       (textChange)="setTo({ text: $event, airportId: to().airportId })"
                       (airportIdChange)="setTo({ text: to().text, airportId: $event })" />
      @if (airportSide() === 'to' && terminals().length > 0) {
        <ng-container *ngTemplateOutlet="terminalPicker" />
      }
      <ng-template #terminalPicker>
        <div>
          <label class="field-label" [for]="idPrefix() + '-terminal'">{{ 'booking.fields.terminal' | translate }}</label>
          <select [id]="idPrefix() + '-terminal'" class="field-input" [name]="idPrefix() + '-terminal'"
                  [ngModel]="terminal()" (ngModelChange)="terminal.set($any($event))">
            <option value="">{{ 'booking.summary.selectTerminal' | translate }}</option>
            @for (t of terminals(); track t) {
              <option [value]="t">{{ t }}</option>
            }
          </select>
        </div>
      </ng-template>
    </div>
  `
})
export class RouteInputsComponent {
  readonly airports = input.required<Airport[]>();
  readonly areas = input.required<RouteArea[]>();
  readonly idPrefix = input.required<string>();
  readonly invalidAirport = input(false);

  readonly airportId = model<number | null>(null);
  readonly terminal = model('');
  readonly areaId = model<number | null>(null);
  readonly direction = model<Direction>('AIRPORT_TO_ADDRESS');
  readonly address = model('');

  readonly from = signal<Place>({ text: '', airportId: null });
  readonly to = signal<Place>({ text: '', airportId: null });
  private seeded = false;

  readonly airportSide = computed<'from' | 'to' | null>(() =>
    this.from().airportId !== null ? 'from' : this.to().airportId !== null ? 'to' : null
  );

  readonly terminals = computed(() => {
    const id = this.airportSide() === 'from' ? this.from().airportId : this.to().airportId;
    const list = this.airports().find((a) => a.id === id)?.terminals;
    return list ? list.split(',').map((t) => t.trim()).filter((t) => t.length > 0) : [];
  });

  constructor() {
    effect(
      () => {
        const airports = this.airports();
        if (this.seeded || airports.length === 0) {
          return;
        }
        this.seeded = true;
        untracked(() => this.seed(airports));
      },
      { allowSignalWrites: true }
    );
    effect(
      () => {
        const airports = this.airports();
        const id = this.airportId();
        if (!this.seeded || id === null || airports.length === 0) {
          return;
        }
        untracked(() => this.applyAirport(airports, id));
      },
      { allowSignalWrites: true }
    );
    effect(
      () => {
        const areas = this.areas();
        const airport = this.airports().find((a) => a.id === this.airportId());
        const inCountry = areas.filter((a) => !airport || a.country === airport.country);
        if (inCountry.length === 1 && untracked(() => this.areaId()) !== inCountry[0].id) {
          untracked(() => this.areaId.set(inCountry[0].id));
        }
      },
      { allowSignalWrites: true }
    );
  }

  setFrom(place: Place): void {
    this.from.set(place);
    if (place.airportId !== null && this.to().airportId !== null) {
      this.to.set({ text: '', airportId: null });
    }
    this.publish();
  }

  setTo(place: Place): void {
    this.to.set(place);
    if (place.airportId !== null && this.from().airportId !== null) {
      this.from.set({ text: '', airportId: null });
    }
    this.publish();
  }

  swap(): void {
    const a = this.from();
    this.from.set(this.to());
    this.to.set(a);
    this.publish();
  }

  private applyAirport(airports: Airport[], id: number): void {
    const current = this.airportSide() === 'from' ? this.from().airportId : this.to().airportId;
    const airport = airports.find((a) => a.id === id);
    if (!airport || current === id) {
      return;
    }
    const place: Place = { text: `${airport.iataCode} — ${airport.nameFr}`, airportId: id };
    const side =
      this.airportSide() ??
      (this.direction() === 'ADDRESS_TO_AIRPORT' || (this.from().text.trim() !== '' && this.to().text.trim() === '') ? 'to' : 'from');
    this.terminal.set('');
    if (side === 'from') {
      this.setFrom(place);
    } else {
      this.setTo(place);
    }
  }

  private seed(airports: Airport[]): void {
    const airport = airports.find((a) => a.id === this.airportId());
    const label = airport ? `${airport.iataCode} — ${airport.nameFr}` : '';
    if (this.direction() === 'AIRPORT_TO_ADDRESS') {
      this.from.set({ text: label, airportId: airport?.id ?? null });
      this.to.set({ text: this.address(), airportId: null });
    } else {
      this.from.set({ text: this.address(), airportId: null });
      this.to.set({ text: label, airportId: airport?.id ?? null });
    }
  }

  private publish(): void {
    const fromAirport = this.from().airportId;
    const toAirport = this.to().airportId;
    const previous = this.airportId();
    const next = fromAirport ?? toAirport;
    this.airportId.set(next);
    if (next !== previous) {
      this.terminal.set('');
    }
    if (toAirport !== null) {
      this.direction.set('ADDRESS_TO_AIRPORT');
      this.address.set(this.from().text);
    } else {
      this.direction.set('AIRPORT_TO_ADDRESS');
      this.address.set(this.to().text);
    }
  }
}
