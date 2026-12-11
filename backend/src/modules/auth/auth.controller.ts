import type { Request, Response } from 'express';
import type { AuthService } from './auth.service';

// Translates HTTP to service calls and back; no business rules live here (D4).
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  // Arrow properties keep `this` bound when Express calls the handler on its own.
  register = async (req: Request, res: Response): Promise<void> => {
    const { name, email, password } = req.body;
    const user = await this.authService.register({ name, email, password });
    res.status(201).json({ user });
  };
}
