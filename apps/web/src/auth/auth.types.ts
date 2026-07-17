export type UserRole = 'ADMIN' | 'STAFF';

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  active: boolean;
}

export interface ApiErrorBody {
  success: false;
  error: {
    code: string;
    message: string;
  };
}
