import { NgTemplateOutlet } from '@angular/common';
import { Component, computed, input, model, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TranslateModule } from '@ngx-translate/core';
import { Direction } from '../core/booking.service';
import { Airport } from '../core/catalog.service';
import { AirportPickerComponent } from './airport-picker.component';

export interface RouteArea {
  id: number;
  country: string;
  label: string;
}

type Side = 'AIRPORT' | 'ADDRESS';

@Component({
  selector: 'app-route-fields',
  standalone: true,
  imports: [FormsModule, TranslateModule, NgTemplateOutlet, AirportPickerComponent],
  template: `
    <div class="space-y-3">
      <div>
        <label class="field-label" [for]="idPrefix() + '-from-type'">{{ 'booking.fields.from' | translate }}</label>
        <select [id]="idPrefix() + '-from-type'" class="field-input" [name]="idPrefix() + '-from-type'"
                [ngModel]="fromSide()" (ngModelChange)="setFromSide($any($event))">
          <option value="AIRPORT">{{ 'booking.type.AIRPORT' | translate }}</option>
          <option value="ADDRESS">{{ 'booking.type.ADDRESS' | translate }}</option>
        </select>
      </div>
      <ng-container *ngTemplateOutlet="fromSide() === 'AIRPORT' ? airportBlock : addressBlock" />

      <div class="flex justify-center">
        <button type="button" class="btn-secondary px-4" (click)="swap()">⇅ {{ 'booking.swap' | translate }}</button>
      </div>

      <div>
        <label class="field-label" [for]="idPrefix() + '-to-type'">{{ 'booking.fields.to' | translate }}</label>
        <select [id]="idPrefix() + '-to-type'" class="field-input" [name]="idPrefix() + '-to-type'"
                [ngModel]="toSide()" (ngModelChange)="setToSide($any($event))">
          <option value="AIRPORT">{{ 'booking.type.AIRPORT' | translate }}</option>
          <option value="ADDRESS">{{ 'booking.type.ADDRESS' | translate }}</option>
        </select>
      </div>
      <ng-container *ngTemplateOutlet="toSide() === 'AIRPORT' ? airportBlock : addressBlock" />
    </div>

    <ng-template #airportBlock>
      <app-airport-picker [inputId]="idPrefix() + '-airport'" [airports]="airports()" [invalid]="invalid()"
                          [airportId]="airportId()" (airportIdChange)="chooseAirport($event)"
                          [terminal]="terminal()" (terminalChange)="terminal.set($event)" />
    </ng-template>

    <ng-template #addressBlock>
      <div>
        <label class="field-label" [for]="idPrefix() + '-country'">{{ 'booking.fields.country' | translate }}</label>
        <select [id]="idPrefix() + '-country'" class="field-input" [name]="idPrefix() + '-country'"
                [ngModel]="addressCountry()" (ngModelChange)="chooseCountry($any($event))">
          <option [ngValue]="null">{{ 'booking.choose' | translate }}</option>
          @for (c of countries(); track c) {
            <option [ngValue]="c">{{ 'booking.country.' + c | translate }}</option>
          }
        </select>
      </div>
      @if (addressCountry() !== null) {
        <div>
          <label class="field-label" [for]="idPrefix() + '-area'">{{ 'booking.fields.city' | translate }}</label>
          <select [id]="idPrefix() + '-area'" class="field-input" [name]="idPrefix() + '-area'"
                  [attr.aria-invalid]="invalid()" [ngModel]="areaId()" (ngModelChange)="areaId.set($any($event))">
            <option [ngValue]="null">{{ 'booking.choose' | translate }}</option>
            @for (a of countryAreas(); track a.id) {
              <option [ngValue]="a.id">{{ a.label }}</option>
            }
          </select>
        </div>
      }
    </ng-template>
  `
})
export class RouteFieldsComponent {
  readonly airports = input.required<Airport[]>();
  readonly areas = input.required<RouteArea[]>();
  readonly idPrefix = input.required<string>();
  readonly invalid = input(false);

  readonly direction = model<Direction>('AIRPORT_TO_ADDRESS');
  readonly airportId = model<number | null>(null);
  readonly terminal = model('');
  readonly areaId = model<number | null>(null);

  private readonly pickedCountry = signal<string | null>(null);

  readonly fromSide = computed<Side>(() => (this.direction() === 'AIRPORT_TO_ADDRESS' ? 'AIRPORT' : 'ADDRESS'));
  readonly toSide = computed<Side>(() => (this.direction() === 'AIRPORT_TO_ADDRESS' ? 'ADDRESS' : 'AIRPORT'));

  readonly countries = computed(() => [...new Set(this.areas().map((a) => a.country))].sort((a, b) => (a === 'FR' ? -1 : b === 'FR' ? 1 : a.localeCompare(b))));

  readonly addressCountry = computed(
    () =>
      this.pickedCountry() ??
      this.areas().find((a) => a.id === this.areaId())?.country ??
      this.airports().find((a) => a.id === this.airportId())?.country ??
      null
  );

  readonly countryAreas = computed(() => this.areas().filter((a) => a.country === this.addressCountry()));

  setFromSide(side: Side): void {
    this.direction.set(side === 'AIRPORT' ? 'AIRPORT_TO_ADDRESS' : 'ADDRESS_TO_AIRPORT');
  }

  setToSide(side: Side): void {
    this.direction.set(side === 'AIRPORT' ? 'ADDRESS_TO_AIRPORT' : 'AIRPORT_TO_ADDRESS');
  }

  swap(): void {
    this.direction.set(this.direction() === 'AIRPORT_TO_ADDRESS' ? 'ADDRESS_TO_AIRPORT' : 'AIRPORT_TO_ADDRESS');
  }

  chooseAirport(id: number | null): void {
    this.airportId.set(id);
    this.pickedCountry.set(null);
    if (this.areaId() !== null && !this.countryAreas().some((a) => a.id === this.areaId())) {
      this.areaId.set(null);
    }
  }

  chooseCountry(country: string | null): void {
    this.pickedCountry.set(country);
    this.areaId.set(null);
  }
}
