import { DynamoDBClient, DescribeTableCommand } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, GetCommand, PutCommand, TransactWriteCommand } from '@aws-sdk/lib-dynamodb';
import type { Room, RoomRepository } from './room-repository';
import type { MatchRecord } from './match-repository';

export class DynamoRoomRepository implements RoomRepository {
  private raw: DynamoDBClient;
  private db: DynamoDBDocumentClient;
  constructor(private table: string, private matchTable: string, region: string, endpoint?: string) {
    this.raw = new DynamoDBClient({ region, endpoint, maxAttempts: 3 });
    this.db = DynamoDBDocumentClient.from(this.raw, { marshallOptions: { removeUndefinedValues: true } });
  }
  async ready() {
    for (const TableName of [this.table, this.matchTable]) {
      const result = await this.raw.send(new DescribeTableCommand({ TableName }));
      if (result.Table?.TableStatus !== 'ACTIVE') throw new Error('Required table is not active: ' + TableName);
    }
  }
  async get(code: string) {
    const result = await this.db.send(new GetCommand({ TableName: this.table, Key: { code }, ConsistentRead: true }));
    if (!result.Item || result.Item.expiresAt <= Date.now() / 1000) return undefined;
    return JSON.parse(result.Item.payload) as Room;
  }
  private item(room: Room) {
    return { code: room.code, roomId: room.id, version: room.version, expiresAt: room.expiresAt, payload: JSON.stringify(room) };
  }
  async create(room: Room) {
    try {
      await this.db.send(new PutCommand({ TableName: this.table, Item: this.item(room),
        ConditionExpression: 'attribute_not_exists(#code) OR #expiry <= :now',
        ExpressionAttributeNames: { '#code': 'code', '#expiry': 'expiresAt' },
        ExpressionAttributeValues: { ':now': Math.floor(Date.now() / 1000) } }));
      return true;
    } catch (e) {
      if ((e as Error).name === 'ConditionalCheckFailedException') return false;
      throw e;
    }
  }
  async save(room: Room, previousVersion: number, finished?: MatchRecord) {
    const put = { TableName: this.table, Item: this.item(room),
      ConditionExpression: ' #id = :id AND #v = :v AND #expiry > :now',
      ExpressionAttributeNames: { '#v': 'version', '#id': 'roomId', '#expiry': 'expiresAt' },
      ExpressionAttributeValues: { ':id': room.id, ':v': previousVersion, ':now': Math.floor(Date.now() / 1000) } };
    try {
      if (finished) {
        // The winning state and its durable result commit together, or neither commits.
        await this.db.send(new TransactWriteCommand({ TransactItems: [
          { Put: put },
          { Put: { TableName: this.matchTable, Item: { pk: 'MATCH', sk: finished.at + '#' + room.id,
            ...finished, expiresAt: Math.floor(Date.now() / 1000) + 90 * 86400 } } },
        ] }));
      } else await this.db.send(new PutCommand(put));
      return true;
    } catch (e) {
      const err = e as Error & { CancellationReasons?: { Code?: string }[] };
      if (err.name === 'ConditionalCheckFailedException' || (err.name === 'TransactionCanceledException' &&
        err.CancellationReasons?.some(r => r.Code === 'ConditionalCheckFailed' || r.Code === 'TransactionConflict'))) return false;
      throw e;
    }
  }
}
