import { BcryptPasswordHasher } from '../../src/modules/auth/bcrypt-password-hasher';
import { JwtTokenIssuer } from '../../src/modules/auth/jwt-token-issuer';
import { UserModel } from '../../src/modules/auth/user.model';
import type { Role } from '../../src/modules/auth/user.repository';
import { BookingModel } from '../../src/modules/bookings/booking.model';
import type { BookingStatus } from '../../src/modules/bookings/booking.repository';
import { EventModel } from '../../src/modules/events/event.model';
import type { Event, NewEvent } from '../../src/modules/events/event.repository';
import { toEvent } from '../../src/modules/events/mongo-event.repository';
import type { Clock } from '../../src/shared/clock';
import { FakeClock } from './fake-clock';
import { TEST_BCRYPT_COST, TEST_JWT_EXPIRES_IN, TEST_JWT_SECRET } from './test-app';

export interface TestUser {
  id: string;
  name: string;
  email: string;
  role: Role;
  // The plain password, so a test can log in as this user.
  password: string;
}

export interface CreateUserOptions {
  role?: Role;
  name?: string;
  email?: string;
  password?: string;
}

let userCount = 0;

// Writes straight through the model, bypassing API validation, so tests can create admins
// (which registration never does) and any user state they need.
export async function createUser(options: CreateUserOptions = {}): Promise<TestUser> {
  userCount += 1;
  const {
    role = 'user',
    name = `Test User ${userCount}`,
    email = `user-${userCount}@example.com`,
    password = 'password123',
  } = options;

  const passwordHash = await new BcryptPasswordHasher(TEST_BCRYPT_COST).hash(password);
  const doc = await UserModel.create({ name, email, role, passwordHash });

  return { id: doc._id.toString(), name: doc.name, email: doc.email, role: doc.role, password };
}

// Uses the production issuer, so a token accepted in tests is one the API itself would issue.
// The clock defaults to FakeClock's default time; pass the test's own clock when it moves time.
export function tokenFor(
  user: Pick<TestUser, 'id' | 'role'>,
  clock: Clock = new FakeClock(),
): string {
  return new JwtTokenIssuer(TEST_JWT_SECRET, TEST_JWT_EXPIRES_IN, clock).issue({
    sub: user.id,
    role: user.role,
  });
}

export interface CreateEventOptions extends Partial<NewEvent> {
  // A fixed ObjectId (24 hex characters), for tests that depend on the id order.
  id?: string;
}

let eventCount = 0;

// Writes straight through the model, bypassing the API and the service, so tests can create
// events the API would refuse: already started, sold out, or with a chosen id.
// The default startsAt is a week after FakeClock's default "now", so the event is upcoming.
export async function createEvent(options: CreateEventOptions = {}): Promise<Event> {
  eventCount += 1;
  const {
    id,
    code = `EVT${eventCount}`,
    name = `Test Event ${eventCount}`,
    venue = 'Test Venue',
    category = 'concert',
    startsAt = new Date('2026-12-08T10:00:00.000Z'),
    priceInPaise = 49900,
    seatsAvailable = 100,
  } = options;

  const doc = await EventModel.create({
    ...(id === undefined ? {} : { _id: id }),
    code,
    name,
    venue,
    category,
    startsAt,
    priceInPaise,
    seatsAvailable,
  });

  return toEvent(doc);
}

export interface CreateBookingOptions {
  // A fixed ObjectId (24 hex characters), for tests that depend on the id order.
  id?: string;
  userId?: string;
  eventId?: string;
  tickets?: number;
  unitPriceInPaise?: number;
  totalPriceInPaise?: number;
  status?: BookingStatus;
  bookedAt?: Date;
  cancelledAt?: Date | null;
}

export interface TestBooking extends Required<Omit<CreateBookingOptions, 'id'>> {
  id: string;
}

// Writes straight through the model, bypassing the service, so tests can set up any booking
// state directly (cancelled, booked long ago, for an event that has since started).
// Without a userId or eventId, a new user or event is created for it.
export async function createBooking(options: CreateBookingOptions = {}): Promise<TestBooking> {
  const userId = options.userId ?? (await createUser()).id;
  const eventId = options.eventId ?? (await createEvent()).id;
  const {
    tickets = 1,
    unitPriceInPaise = 49900,
    totalPriceInPaise = unitPriceInPaise * tickets,
    status = 'confirmed',
    bookedAt = new FakeClock().now(),
    cancelledAt = null,
  } = options;

  const doc = await BookingModel.create({
    ...(options.id === undefined ? {} : { _id: options.id }),
    user: userId,
    event: eventId,
    tickets,
    unitPriceInPaise,
    totalPriceInPaise,
    status,
    bookedAt,
    cancelledAt,
  });

  return {
    id: doc._id.toString(),
    userId,
    eventId,
    tickets,
    unitPriceInPaise,
    totalPriceInPaise,
    status,
    bookedAt,
    cancelledAt,
  };
}
