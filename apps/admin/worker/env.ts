export interface Env {
  DB: D1Database;
  FILES: R2Bucket;
  ASSETS: Fetcher;
  ACCESS_TEAM_DOMAIN: string;
  ACCESS_AUD: string;
  ALLOW_UNAUTHENTICATED: string;
  AGENCY_NAME: string;
}

export type AppEnv = { Bindings: Env; Variables: { user: string } };
