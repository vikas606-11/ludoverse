const env = process.env;

/** All runtime configuration comes from environment variables (12-factor). */
export const config = {
  port: Number(env.PORT ?? 3001),
  region: env.AWS_REGION ?? env.AWS_DEFAULT_REGION ?? 'ap-south-1',
  /** When set, match history is stored in DynamoDB; otherwise a local JSON file is used. */
  matchTable: env.MATCH_TABLE ?? '',
  dataDir: env.DATA_DIR ?? `${process.cwd()}/server/data`,
  matchHistoryLimit: 500,
  shutdownGraceMs: 10_000,
} as const;
