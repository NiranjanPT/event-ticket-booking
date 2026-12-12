import type { RequestHandler } from 'express';
import { AuthController } from './modules/auth/auth.controller';
import { createAuthenticate } from './modules/auth/auth.middleware';
import { AuthService } from './modules/auth/auth.service';
import { BcryptPasswordHasher } from './modules/auth/bcrypt-password-hasher';
import { JwtTokenIssuer } from './modules/auth/jwt-token-issuer';
import { JwtTokenVerifier } from './modules/auth/jwt-token-verifier';
import { MongoUserRepository } from './modules/auth/mongo-user.repository';
import { EventController } from './modules/events/event.controller';
import type { Clock } from './shared/clock';

export interface ContainerOptions {
  jwtSecret: string;
  jwtExpiresIn: string;
  clock: Clock;
  bcryptCost?: number;
}

export interface Container {
  authController: AuthController;
  eventController: EventController;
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

  return {
    authController: new AuthController(authService),
    eventController: new EventController(),
    authenticate: createAuthenticate(new JwtTokenVerifier(options.jwtSecret, clock)),
  };
}
