import { Stack, StackProps, Duration } from 'aws-cdk-lib';
import { Construct } from 'constructs';
import * as sqs from 'aws-cdk-lib/aws-sqs';

export class QueueStack extends Stack {
  public readonly analyticsQueue: sqs.Queue;
  public readonly deadLetterQueue: sqs.Queue;

  constructor(scope: Construct, id: string, props?: StackProps) {
    super(scope, id, props);

    // Dead-letter queue
    this.deadLetterQueue = new sqs.Queue(this, 'AnalyticsDlq', {
      queueName: 'url-analytics-dlq',
      retentionPeriod: Duration.days(14),
      encryption: sqs.QueueEncryption.SQS_MANAGED,
    });

    // Main analytics queue with DLQ
    this.analyticsQueue = new sqs.Queue(this, 'AnalyticsQueue', {
      queueName: 'url-analytics',
      visibilityTimeout: Duration.seconds(60),
      retentionPeriod: Duration.days(7),
      encryption: sqs.QueueEncryption.SQS_MANAGED,
      deadLetterQueue: {
        queue: this.deadLetterQueue,
        maxReceiveCount: 3,
      },
    });
  }
}
