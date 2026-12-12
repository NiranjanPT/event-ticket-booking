import type { RequestHandler } from 'express';
import { AuthController } from './modules/auth/auth.controller';
import { createAuthenticate } from './modules/auth/auth.middleware';
import { AuthService } from './modules/auth/auth.service';
import { BcryptPasswordHasher } from './modules/auth/bcrypt-password-hasher';
import { JwtTokenIssuer } from './modules/auth/jwt-token-issuer';
import { JwtTokenVerifier } from './modules/auth/jwt-token-verifier';
import { MongoUserRepository } from './modules/auth/mongo-user.repository';
import { BookingController } from './modules/bookings/booking.controller';
import { BookingService } from './modules/bookings/booking.service';
import { MongoBookingRepository } from './modules/bookings/mongo-booking.repository';
import { EventController } from './modules/events/event.controller';
import { EventService } from './modules/events/event.service';
import { MongoEventRepository } from './modules/events/mongo-event.repository';
import type { Clock } from './shared/clock';
import { MongoUnitOfWork } from './shared/mongo-unit-of-work';

export interface ContainerOptions {
  jwtSecret: string;
  jwtExpiresIn: string;
  clock: Clock;
  bcryptCost?: number;
}

export interface Container {
  authController: AuthController;
  eventController: EventController;
  bookingController: BookingController;
  authenticate: RequestHandler;
}

// Composition root: the only place that picks concrete implementations for the interfaces (D4).
export function buildContainer(options: ContainerOptions): Container {
  // One clock for issuing tokens, verifying them and every time rule, so they never disagree.
  const { clock } = options;

  const authService = new AuthService({
    users: new MongoUserRepository(),
    hasher: new BcryptPasswordHasher(options.bcryptCost),
    tokens: new JwtTokenIssuer(options.jwtSecret, options.jwtExpiresIn, clock),
  });

  // One instance of each repository, shared by both services.
  const events = new MongoEventRepository();
  const bookings = new MongoBookingRepository();
  const unitOfWork = new MongoUnitOfWork();
  const eventService = new EventService({
    events,
    clock,
    confirmedBookings: bookings,
    unitOfWork,
  });
  const bookingService = new BookingService({ events, bookings, unitOfWork, clock });

  return {
    authController: new AuthController(authService),
    eventController: new EventController(eventService),
    bookingController: new BookingController(bookingService),
    authenticate: createAuthenticate(new JwtTokenVerifier(options.jwtSecret, clock)),
  };
}
