import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { Localized } from './localized';

export const FREE_CANCELLATION_HOURS = 24;

export type Direction = 'AIRPORT_TO_ADDRESS' | 'ADDRESS_TO_AIRPORT';
export type BookingStatus = 'PENDING' | 'CONFIRMED' | 'ASSIGNED' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED';
export type PaymentMethod = 'CASH' | 'CARD';

export interface CheckoutSession {
  url: string;
}
export type PaymentStatus = 'UNPAID' | 'PAID' | 'REFUNDED';

export interface Quote {
  airportId: number;
  zoneId: number;
  vehicleTypeId: number;
  priceTnd: number;
  currency: string;
  amount: number;
  exchangeRate: number | null;
  demo: boolean;
}

/** Price of one leg, number of legs and total: all computed by the server. */
export interface BookingQuote {
  leg: Quote;
  legs: number;
  totalAmount: number;
}

export interface QuoteParams {
  airportId: number;
  zoneId: number;
  vehicleTypeId: number;
  currency: string;
  roundTrip: boolean;
}

export interface CreateBookingRequest {
  airportId: number;
  direction: Direction;
  zoneId: number;
  address: string;
  flightNumber?: string;
  pickupAt: string;
  passengers: number;
  luggageCount: number;
  vehicleTypeId: number;
  notes?: string;
  terminal?: string;
  currency: string;
  paymentMethod: PaymentMethod;
  returnPickupAt?: string;
  returnFlightNumber?: string;
}

export interface Booking {
  id: number;
  reference: string;
  groupId: string | null;
  direction: Direction;
  status: BookingStatus;
  airport: Localized & { id: number; iataCode: string; country: string; timeZone: string };
  zone: Localized & { id: number; code: string };
  address: string;
  flightNumber: string | null;
  pickupAt: string;
  passengers: number;
  luggageCount: number;
  vehicleType: Localized & { id: number; code: string; models: string | null; maxPassengers: number };
  notes: string | null;
  terminal: string | null;
  priceTnd: number;
  currency: string;
  exchangeRate: number | null;
  amount: number;
  priceDemo: boolean;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  cancellable: boolean;
  editable: boolean;
  createdAt: string;
  freeCancellationUntil: string;
  cancellableByCustomer: boolean;
  driver: { fullName: string; phone: string | null } | null;
}

/** The practical details a customer may change while a booking is PENDING or CONFIRMED. */
export interface UpdateBookingRequest {
  address: string;
  flightNumber: string;
  pickupAt: string;
  luggageCount: number;
  notes: string;
}

export interface GuestBookingRequest {
  fullName: string;
  email: string;
  phone: string;
  booking: CreateBookingRequest;
}

export interface GuestBookingsCreated {
  groupId: string | null;
  bookings: { booking: Booking; accessToken: string }[];
}

export interface BookingsCreated {
  groupId: string | null;
  bookings: Booking[];
}

@Injectable({ providedIn: 'root' })
export class BookingService {
  private readonly http = inject(HttpClient);

  quote(params: QuoteParams): Observable<BookingQuote> {
    const query = new HttpParams()
      .set('airportId', params.airportId)
      .set('zoneId', params.zoneId)
      .set('vehicleTypeId', params.vehicleTypeId)
      .set('currency', params.currency)
      .set('roundTrip', params.roundTrip);
    return this.http.get<BookingQuote>('/api/public/booking-quote', { params: query });
  }

  create(request: CreateBookingRequest): Observable<BookingsCreated> {
    return this.http.post<BookingsCreated>('/api/bookings', request);
  }

  createAsGuest(request: GuestBookingRequest): Observable<GuestBookingsCreated> {
    return this.http.post<GuestBookingsCreated>('/api/public/guest-bookings', request);
  }

  trip(reference: string, token: string): Observable<Booking> {
    return this.http.get<Booking>(`/api/public/trips/${encodeURIComponent(reference)}`, { params: { token } });
  }

  cancelTrip(reference: string, token: string): Observable<Booking> {
    return this.http.post<Booking>(`/api/public/trips/${encodeURIComponent(reference)}/cancel`, {}, { params: { token } });
  }

  paymentMethods(): Observable<PaymentMethod[]> {
    return this.http.get<PaymentMethod[]>('/api/public/payment-methods');
  }

  checkout(id: number): Observable<CheckoutSession> {
    return this.http.post<CheckoutSession>(`/api/bookings/${id}/checkout`, {});
  }

  checkoutTrip(reference: string, token: string): Observable<CheckoutSession> {
    return this.http.post<CheckoutSession>(`/api/public/trips/${encodeURIComponent(reference)}/checkout`, {}, { params: { token } });
  }

  mine(): Observable<Booking[]> {
    return this.http.get<Booking[]>('/api/bookings');
  }

  get(id: number): Observable<Booking> {
    return this.http.get<Booking>(`/api/bookings/${id}`);
  }

  update(id: number, request: UpdateBookingRequest): Observable<Booking> {
    return this.http.put<Booking>(`/api/bookings/${id}`, request);
  }

  cancel(id: number): Observable<Booking> {
    return this.http.post<Booking>(`/api/bookings/${id}/cancel`, {});
  }
}
