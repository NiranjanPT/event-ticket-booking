export type Role = 'user' | 'admin';

export interface User {
  id: string;
  name: string;
  email: string;
  role: Role;
  passwordHash: string;
}

export type NewUser = Omit<User, 'id'>;

// The service depends on this interface only; the Mongoose implementation is wired in container.ts (D4).
export interface UserRepository {
  create(user: NewUser): Promise<User>;
  findByEmail(email: string): Promise<User | null>;
}
