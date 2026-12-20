import { Component, computed, input } from '@angular/core';
import { TranslateModule } from '@ngx-translate/core';
import { flightTrackUrl } from '../core/flight-link';

@Component({
  selector: 'app-flight-link',
  standalone: true,
  imports: [TranslateModule],
  template: `
    @if (url(); as href) {
      <a class="ms-2 text-sm font-semibold text-brand hover:underline" [href]="href" target="_blank" rel="noopener noreferrer">{{ 'bookings.trackFlight' | translate }}</a>
    }
  `
})
export class FlightLinkComponent {
  readonly flight = input<string | null>(null);
  readonly url = computed(() => flightTrackUrl(this.flight()));
}
