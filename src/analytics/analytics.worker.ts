import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { SqsService } from '../queue/sqs.service';
import { AnalyticsService, ClickEvent } from './analytics.service';

@Injectable()
export class AnalyticsWorker implements OnModuleDestroy {
  private readonly logger = new Logger(AnalyticsWorker.name);
  private running = false;

  constructor(
    private readonly sqs: SqsService,
    private readonly analytics: AnalyticsService,
  ) {}

  async start(): Promise<void> {
    this.running = true;
    this.logger.log('Analytics worker started');

    while (this.running) {
      try {
        const messages = await this.sqs.receiveMessages(10);
        if (messages.length === 0) continue;

        this.logger.debug(`Processing ${messages.length} analytics messages`);

        const events: ClickEvent[] = [];
        const receiptHandles: string[] = [];

        for (const msg of messages) {
          if (!msg.Body) continue;
          try {
            const body = JSON.parse(msg.Body) as ClickEvent & { type: string };
            if (body.type === 'click') {
              events.push(body);
              if (msg.ReceiptHandle) receiptHandles.push(msg.ReceiptHandle);
            }
          } catch {
            this.logger.warn(`Failed to parse message: ${msg.MessageId}`);
          }
        }

        if (events.length > 0) {
          await this.analytics.processClickBatch(events);
        }

        await Promise.allSettled(receiptHandles.map((h) => this.sqs.deleteMessage(h)));
      } catch (err) {
        this.logger.error(`Analytics worker loop error: ${err}`);
        await new Promise((r) => setTimeout(r, 5000));
      }
    }

    this.logger.log('Analytics worker stopped');
  }

  onModuleDestroy() {
    this.running = false;
  }
}
