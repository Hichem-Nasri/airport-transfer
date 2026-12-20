import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, catchError, map, of, shareReplay } from 'rxjs';
import { Localized } from './localized';

export interface Airport extends Localized {
  id: number;
  iataCode: string;
  country: string;
  timeZone: string;
  terminals: string | null;
}

export interface Area extends Localized {
  id: number;
  code: string;
  zoneId: number;
}

export interface ZoneWithAreas extends Localized {
  id: number;
  code: string;
  country: string;
  areas: Area[];
}

export interface VehicleType extends Localized {
  id: number;
  code: string;
  models: string | null;
  minPassengers: number;
  maxPassengers: number;
}

export interface RouteEstimate {
  distanceKm: number;
  durationMinutes: number;
}

export const ENABLED_COUNTRIES = ['FR'];

/** Read-only public catalog, fetched once and cached. */
@Injectable({ providedIn: 'root' })
export class CatalogService {
  private readonly http = inject(HttpClient);

  private readonly airports$ = this.http.get<Airport[]>('/api/public/airports').pipe(
    map((list) => list.filter((a) => ENABLED_COUNTRIES.includes(a.country))),
    shareReplay(1)
  );
  private readonly zones$ = this.http.get<ZoneWithAreas[]>('/api/public/zones').pipe(
    map((list) => list.filter((z) => ENABLED_COUNTRIES.includes(z.country))),
    shareReplay(1)
  );
  private readonly vehicleTypes$ = this.http.get<VehicleType[]>('/api/public/vehicle-types').pipe(shareReplay(1));

  airports(): Observable<Airport[]> {
    return this.airports$;
  }

  zones(): Observable<ZoneWithAreas[]> {
    return this.zones$;
  }

  routeEstimate(airportId: number, zoneId: number): Observable<RouteEstimate | null> {
    const params = new HttpParams().set('airportId', airportId).set('zoneId', zoneId);
    return this.http.get<RouteEstimate>('/api/public/route-estimate', { params }).pipe(catchError(() => of(null)));
  }

  vehicleTypes(): Observable<VehicleType[]> {
    return this.vehicleTypes$;
  }
}
