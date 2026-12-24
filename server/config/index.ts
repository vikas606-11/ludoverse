const env = process.env;

/** All runtime configuration comes from environment variables (12-factor). */
export const config = {
  port: Number(env.PORT ?? 3001),
  host: env.HOST ?? (env.NODE_ENV === "production" ? "0.0.0.0" : "127.0.0.1"),
  region: env.AWS_REGION ?? env.AWS_DEFAULT_REGION ?? 'ap-south-1',
  /** When set, match history is stored in DynamoDB; otherwise a local JSON file is used. */
  matchTable: env.MATCH_TABLE ?? '',
  roomTable: env.ROOM_TABLE ?? '',
  dynamoEndpoint: env.DYNAMODB_ENDPOINT || undefined,
  roomPollMs: Math.max(500, Number(env.ROOM_POLL_MS) || 1000),
  allowedOrigin: env.ALLOWED_ORIGIN || '',
  dataDir: env.DATA_DIR ?? `${process.cwd()}/server/data`,
  matchHistoryLimit: 500,
  shutdownGraceMs: 10_000,
} as const;
