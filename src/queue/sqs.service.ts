import { Injectable, Logger } from '@nestjs/common';
import {
  SQSClient,
  SendMessageCommand,
  ReceiveMessageCommand,
  DeleteMessageCommand,
  Message,
} from '@aws-sdk/client-sqs';
import { AppConfigService } from '../config/config.service';

@Injectable()
export class SqsService {
  private readonly client: SQSClient;
  private readonly queueUrl: string;
  private readonly logger = new Logger(SqsService.name);

  constructor(private readonly config: AppConfigService) {
    const clientConfig: Record<string, unknown> = { region: config.awsRegion };
    if (config.useLocalstack) {
      clientConfig.endpoint = config.localstackEndpoint;
      clientConfig.credentials = { accessKeyId: 'test', secretAccessKey: 'test' };
    }
    this.client = new SQSClient(clientConfig);
    this.queueUrl = config.sqsAnalyticsQueueUrl;
  }

  async sendMessage(body: Record<string, unknown>): Promise<void> {
    await this.client.send(
      new SendMessageCommand({
        QueueUrl: this.queueUrl,
        MessageBody: JSON.stringify(body),
      }),
    );
  }

  async receiveMessages(maxMessages: number = 10): Promise<Message[]> {
    const result = await this.client.send(
      new ReceiveMessageCommand({
        QueueUrl: this.queueUrl,
        MaxNumberOfMessages: maxMessages,
        WaitTimeSeconds: 20,
        VisibilityTimeout: 60,
      }),
    );
    return result.Messages || [];
  }

  async deleteMessage(receiptHandle: string): Promise<void> {
    await this.client.send(
      new DeleteMessageCommand({
        QueueUrl: this.queueUrl,
        ReceiptHandle: receiptHandle,
      }),
    );
  }
}
