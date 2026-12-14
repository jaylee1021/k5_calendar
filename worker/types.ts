export interface WorkerEnv {
  DB: D1Database;
  ADMIN_PASSCODE?: string;
  SESSION_SECRET?: string;
  APP_ENV?: string;
}
