import { AuthController } from './modules/auth/auth.controller';
import { AuthService } from './modules/auth/auth.service';
import { BcryptPasswordHasher } from './modules/auth/bcrypt-password-hasher';
import { MongoUserRepository } from './modules/auth/mongo-user.repository';

export interface ContainerOptions {
  bcryptCost?: number;
}

export interface Container {
  authController: AuthController;
}

// Composition root: the only place that picks concrete implementations for the interfaces (D4).
export function buildContainer(options: ContainerOptions): Container {
  const authService = new AuthService({
    users: new MongoUserRepository(),
    hasher: new BcryptPasswordHasher(options.bcryptCost),
  });

  return { authController: new AuthController(authService) };
}
