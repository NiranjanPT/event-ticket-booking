import type { Request, Response } from 'express';
import { parseOrThrow } from '../../shared/validation';
import { loginBodySchema, registerBodySchema } from './auth.schemas';
import type { AuthService } from './auth.service';

// Translates HTTP to service calls and back; no business rules live here (D4).
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  // Arrow properties keep `this` bound when Express calls the handler on its own.
  register = async (req: Request, res: Response): Promise<void> => {
    const body = parseOrThrow(registerBodySchema, req.body);
    const user = await this.authService.register(body);
    res.status(201).json({ user });
  };

  login = async (req: Request, res: Response): Promise<void> => {
    const body = parseOrThrow(loginBodySchema, req.body);
    const result = await this.authService.login(body);
    res.status(200).json(result);
  };
}
