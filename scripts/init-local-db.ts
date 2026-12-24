// Only for disposable DynamoDB Local. Never sends table creation to AWS.
import { DynamoDBClient, CreateTableCommand, DescribeTableCommand, waitUntilTableExists } from '@aws-sdk/client-dynamodb';

export async function initLocalDb(endpoint: string, rooms: string, matches: string) {
  const url = new URL(endpoint);
  if (url.protocol !== 'http:' || !['localhost', '127.0.0.1', 'ddb'].includes(url.hostname)) throw new Error('Only local DynamoDB endpoints are permitted');
  const db = new DynamoDBClient({ endpoint, region: 'ap-south-1', credentials: { accessKeyId: 'local', secretAccessKey: 'local' } });
  for (const [TableName, keys] of [[rooms, ['code']], [matches, ['pk', 'sk']]] as const) {
    try { await db.send(new DescribeTableCommand({ TableName })); }
    catch (e) {
      if ((e as Error).name !== 'ResourceNotFoundException') throw e;
      await db.send(new CreateTableCommand({ TableName, BillingMode: 'PAY_PER_REQUEST',
        KeySchema: keys.map((AttributeName, i) => ({ AttributeName, KeyType: i === 0 ? 'HASH' : 'RANGE' })),
        AttributeDefinitions: keys.map(AttributeName => ({ AttributeName, AttributeType: 'S' })) }));
      await waitUntilTableExists({ client: db, maxWaitTime: 30 }, { TableName });
    }
  }
  db.destroy();
}
if (process.argv[1]?.endsWith('init-local-db.ts')) {
  const endpoint = process.env.DYNAMODB_ENDPOINT ?? 'http://localhost:8000';
  void initLocalDb(endpoint, process.env.ROOM_TABLE ?? 'ludoverse-local-rooms', process.env.MATCH_TABLE ?? 'ludoverse-local-matches')
    .then(() => console.log('Local tables ready')).catch(e => { console.error(e); process.exit(1); });
}
