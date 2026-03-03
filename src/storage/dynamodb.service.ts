import { Injectable, Logger } from '@nestjs/common';
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import {
  DynamoDBDocumentClient,
  PutCommand,
  GetCommand,
  UpdateCommand,
  QueryCommand,
} from '@aws-sdk/lib-dynamodb';
import { AppConfigService } from '../config/config.service';
import { WithRetry } from '../common/decorators/retry.decorator';
import { UrlRecord, AnalyticsRecord } from './schemas/url-record.interface';

@Injectable()
export class DynamoDBService {
  private readonly docClient: DynamoDBDocumentClient;
  private readonly logger = new Logger(DynamoDBService.name);

  constructor(private readonly config: AppConfigService) {
    const clientConfig: Record<string, unknown> = { region: config.awsRegion };
    if (config.useLocalstack) {
      clientConfig.endpoint = config.localstackEndpoint;
      clientConfig.credentials = { accessKeyId: 'test', secretAccessKey: 'test' };
    }
    const client = new DynamoDBClient(clientConfig);
    this.docClient = DynamoDBDocumentClient.from(client, {
      marshallOptions: { removeUndefinedValues: true },
    });
  }

  @WithRetry({ maxAttempts: 3, baseDelay: 0.1 })
  async incrementCounter(): Promise<bigint> {
    const result = await this.docClient.send(
      new UpdateCommand({
        TableName: this.config.dynamodbUrlsTable,
        Key: { shortCode: 'COUNTER' },
        UpdateExpression: 'ADD #v :one',
        ExpressionAttributeNames: { '#v': 'counterValue' },
        ExpressionAttributeValues: { ':one': 1 },
        ReturnValues: 'UPDATED_NEW',
      }),
    );
    return BigInt(result.Attributes!['counterValue'] as number);
  }

  @WithRetry({ maxAttempts: 3, baseDelay: 0.1 })
  async putUrl(record: UrlRecord): Promise<void> {
    await this.docClient.send(
      new PutCommand({
        TableName: this.config.dynamodbUrlsTable,
        Item: record,
        ConditionExpression: 'attribute_not_exists(shortCode)',
      }),
    );
    this.logger.debug({ shortCode: record.shortCode }, 'URL record written');
  }

  @WithRetry({ maxAttempts: 2, baseDelay: 0.05 })
  async getUrl(shortCode: string): Promise<UrlRecord | null> {
    const result = await this.docClient.send(
      new GetCommand({
        TableName: this.config.dynamodbUrlsTable,
        Key: { shortCode },
      }),
    );
    if (!result.Item) return null;
    return result.Item as UrlRecord;
  }

  async incrementClickCount(shortCode: string): Promise<void> {
    await this.docClient.send(
      new UpdateCommand({
        TableName: this.config.dynamodbUrlsTable,
        Key: { shortCode },
        UpdateExpression: 'ADD clickCount :one',
        ExpressionAttributeValues: { ':one': 1 },
      }),
    );
  }

  async deactivateUrl(shortCode: string): Promise<void> {
    await this.docClient.send(
      new UpdateCommand({
        TableName: this.config.dynamodbUrlsTable,
        Key: { shortCode },
        UpdateExpression: 'SET isActive = :false',
        ExpressionAttributeValues: { ':false': false },
      }),
    );
  }

  async putAnalytics(record: AnalyticsRecord): Promise<void> {
    await this.docClient.send(
      new PutCommand({
        TableName: this.config.dynamodbAnalyticsTable,
        Item: record,
      }),
    );
  }

  async queryAnalytics(
    shortCode: string,
    fromDate: string,
    toDate: string,
    limit: number = 1000,
  ): Promise<AnalyticsRecord[]> {
    const result = await this.docClient.send(
      new QueryCommand({
        TableName: this.config.dynamodbAnalyticsTable,
        KeyConditionExpression: 'shortCode = :sc AND sk BETWEEN :from AND :to',
        ExpressionAttributeValues: {
          ':sc': shortCode,
          ':from': fromDate,
          ':to': toDate,
        },
        ScanIndexForward: false,
        Limit: limit,
      }),
    );
    return (result.Items || []) as AnalyticsRecord[];
  }

  async listUrlsByUser(userId: string, limit: number = 20): Promise<UrlRecord[]> {
    const result = await this.docClient.send(
      new QueryCommand({
        TableName: this.config.dynamodbUrlsTable,
        IndexName: 'userId-createdAt-index',
        KeyConditionExpression: 'userId = :uid',
        ExpressionAttributeValues: { ':uid': userId },
        ScanIndexForward: false,
        Limit: limit,
      }),
    );
    return (result.Items || []) as UrlRecord[];
  }

  async healthCheck(): Promise<boolean> {
    try {
      await this.docClient.send(
        new GetCommand({
          TableName: this.config.dynamodbUrlsTable,
          Key: { shortCode: '__health__' },
        }),
      );
      return true;
    } catch {
      return false;
    }
  }
}
