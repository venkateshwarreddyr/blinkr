import { mockClient } from 'aws-sdk-client-mock';
import { DynamoDBDocumentClient, UpdateCommand, PutCommand, GetCommand } from '@aws-sdk/lib-dynamodb';
import { DynamoDBService } from '../../src/storage/dynamodb.service';
import { AppConfigService } from '../../src/config/config.service';
import { UrlRecord } from '../../src/storage/schemas/url-record.interface';

const ddbMock = mockClient(DynamoDBDocumentClient);

const mockConfig = {
  awsRegion: 'us-east-1',
  dynamodbUrlsTable: 'url-shortener-urls',
  dynamodbAnalyticsTable: 'url-shortener-analytics',
  useLocalstack: false,
  localstackEndpoint: 'http://localhost:4566',
} as AppConfigService;

describe('DynamoDBService', () => {
  let service: DynamoDBService;

  beforeEach(() => {
    ddbMock.reset();
    service = new DynamoDBService(mockConfig);
  });

  describe('incrementCounter', () => {
    it('returns BigInt counter value', async () => {
      ddbMock.on(UpdateCommand).resolves({
        Attributes: { counterValue: 42 },
      });

      const result = await service.incrementCounter();
      expect(result).toBe(42n);
    });
  });

  describe('putUrl', () => {
    it('writes URL record with condition check', async () => {
      ddbMock.on(PutCommand).resolves({});

      const record: UrlRecord = {
        shortCode: 'abc1234',
        originalUrl: 'https://example.com',
        userId: 'user-1',
        createdAt: '2026-01-01T00:00:00Z',
        expiresAt: '2027-01-01T00:00:00Z',
        isActive: true,
        clickCount: 0,
        ttl: 9999999999,
      };

      await expect(service.putUrl(record)).resolves.toBeUndefined();

      const calls = ddbMock.commandCalls(PutCommand);
      expect(calls).toHaveLength(1);
      expect(calls[0].args[0].input.TableName).toBe('url-shortener-urls');
      expect(calls[0].args[0].input.ConditionExpression).toBe(
        'attribute_not_exists(shortCode)',
      );
    });
  });

  describe('getUrl', () => {
    it('returns URL record when found', async () => {
      const record: UrlRecord = {
        shortCode: 'abc1234',
        originalUrl: 'https://example.com',
        userId: 'user-1',
        createdAt: '2026-01-01T00:00:00Z',
        expiresAt: '2027-01-01T00:00:00Z',
        isActive: true,
        clickCount: 5,
        ttl: 9999999999,
      };
      ddbMock.on(GetCommand).resolves({ Item: record });

      const result = await service.getUrl('abc1234');
      expect(result).toEqual(record);
    });

    it('returns null when not found', async () => {
      ddbMock.on(GetCommand).resolves({ Item: undefined });

      const result = await service.getUrl('missing');
      expect(result).toBeNull();
    });
  });

  describe('deactivateUrl', () => {
    it('sets isActive to false', async () => {
      ddbMock.on(UpdateCommand).resolves({});

      await expect(service.deactivateUrl('abc1234')).resolves.toBeUndefined();

      const calls = ddbMock.commandCalls(UpdateCommand);
      const updateCall = calls.find(
        (c) => c.args[0].input.UpdateExpression === 'SET isActive = :false',
      );
      expect(updateCall).toBeDefined();
    });
  });

  describe('healthCheck', () => {
    it('returns true on successful read', async () => {
      ddbMock.on(GetCommand).resolves({});
      const result = await service.healthCheck();
      expect(result).toBe(true);
    });

    it('returns false on error', async () => {
      ddbMock.on(GetCommand).rejects(new Error('DynamoDB unavailable'));
      const result = await service.healthCheck();
      expect(result).toBe(false);
    });
  });
});
