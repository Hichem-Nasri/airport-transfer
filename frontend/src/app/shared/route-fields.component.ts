import { Component, computed, effect, input, model, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TranslateModule } from '@ngx-translate/core';
import { Airport } from '../core/catalog.service';
import { AirportPickerComponent } from './airport-picker.component';

export interface RouteArea {
  id: number;
  country: string;
  label: string;
}

@Component({
  selector: 'app-route-fields',
  standalone: true,
  imports: [FormsModule, TranslateModule, AirportPickerComponent],
  template: `
    <div class="space-y-3">
      @if (showCountry()) {
        <div>
          <label class="field-label" [for]="idPrefix() + '-country'">{{ 'booking.fields.country' | translate }}</label>
          <select [id]="idPrefix() + '-country'" class="field-input" [name]="idPrefix() + '-country'"
                  [ngModel]="country()" (ngModelChange)="chooseCountry($any($event))">
            @for (c of countries(); track c) {
              <option [ngValue]="c">{{ 'booking.country.' + c | translate }}</option>
            }
          </select>
        </div>
      }

      <div>
        <app-airport-picker [inputId]="idPrefix() + '-airport'" [airports]="countryAirports()" [invalid]="invalidAirport()" [showTerminal]="showTerminal()"
                            [airportId]="airportId()" (airportIdChange)="airportId.set($event)"
                            [terminal]="terminal()" (terminalChange)="terminal.set($event)" />
      </div>

      @if (countryAreas().length > 1) {
      <div>
        <label class="field-label" [for]="idPrefix() + '-area'">{{ 'booking.fields.city' | translate }}</label>
        <select [id]="idPrefix() + '-area'" class="field-input" [name]="idPrefix() + '-area'"
                [attr.aria-invalid]="invalidArea()" [ngModel]="areaId()" (ngModelChange)="areaId.set($any($event))">
          <option [ngValue]="null">{{ 'booking.choose' | translate }}</option>
          @for (a of countryAreas(); track a.id) {
            <option [ngValue]="a.id">{{ a.label }}</option>
          }
        </select>
      </div>
      }
    </div>
  `
})
export class RouteFieldsComponent {
  readonly airports = input.required<Airport[]>();
  readonly areas = input.required<RouteArea[]>();
  readonly idPrefix = input.required<string>();
  readonly countries = input<string[]>(['FR']);
  readonly showCountry = input(false);
  readonly showTerminal = input(true);
  readonly defaultCountry = input<string | null>(null);
  readonly invalidAirport = input(false);
  readonly invalidArea = input(false);

  readonly airportId = model<number | null>(null);
  readonly terminal = model('');
  readonly areaId = model<number | null>(null);

  private readonly picked = signal<string | null>(null);

  readonly country = computed(
    () =>
      this.picked() ??
      this.airports().find((a) => a.id === this.airportId())?.country ??
      this.areas().find((a) => a.id === this.areaId())?.country ??
      this.defaultCountry() ??
      this.countries()[0]
  );

  readonly countryAirports = computed(() => this.airports().filter((a) => a.country === this.country()));
  readonly countryAreas = computed(() => this.areas().filter((a) => a.country === this.country()));

  constructor() {
    effect(
      () => {
        const only = this.countryAreas();
        if (only.length === 1 && this.areaId() !== only[0].id) {
          this.areaId.set(only[0].id);
        }
      },
      { allowSignalWrites: true }
    );
  }

  chooseCountry(country: string): void {
    this.picked.set(country);
    this.airportId.set(null);
    this.terminal.set('');
    this.areaId.set(null);
  }
}
