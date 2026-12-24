import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, PutCommand, QueryCommand } from '@aws-sdk/lib-dynamodb';
import type { MatchRecord, MatchRepository } from './match-repository';

const PK = 'MATCH';
const TTL_SECONDS = 90 * 24 * 3600;

/**
 * Table layout: pk = "MATCH" (single partition, fine for this volume), sk = "<ISO time>#<room code>".
 * Newest-first listing is a reverse Query on the sort key. `expiresAt` is the table's TTL attribute.
 */
export class DynamoMatchRepository implements MatchRepository {
  private doc: DynamoDBDocumentClient;

  constructor(private table: string, region: string, client?: DynamoDBDocumentClient, endpoint?: string) {
    this.doc = client ?? DynamoDBDocumentClient.from(new DynamoDBClient({ region, endpoint, maxAttempts: 3 }), {
      marshallOptions: { removeUndefinedValues: true },
    });
  }

  async save(match: MatchRecord): Promise<void> {
    await this.doc.send(new PutCommand({
      TableName: this.table,
      Item: { pk: PK, sk: `${match.at}#${match.code}`, ...match, expiresAt: Math.floor(Date.now() / 1000) + TTL_SECONDS },
    }));
  }

  async recent(limit: number): Promise<MatchRecord[]> {
    const res = await this.doc.send(new QueryCommand({
      TableName: this.table,
      KeyConditionExpression: 'pk = :pk',
      ExpressionAttributeValues: { ':pk': PK },
      ScanIndexForward: false,
      Limit: limit,
    }));
    return (res.Items ?? []).map(({ pk: _pk, sk: _sk, expiresAt: _ttl, ...rest }) => rest as MatchRecord);
  }
}
