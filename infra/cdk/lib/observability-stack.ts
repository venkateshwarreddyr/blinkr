import { Stack, StackProps, Duration } from 'aws-cdk-lib';
import { Construct } from 'constructs';
import * as cloudwatch from 'aws-cdk-lib/aws-cloudwatch';
import * as sqs from 'aws-cdk-lib/aws-sqs';

export interface ObservabilityStackProps extends StackProps {
  ecsClusterName: string;
  apiServiceName: string;
  workerServiceName: string;
  dlq: sqs.Queue;
  analyticsQueue: sqs.Queue;
}

export class ObservabilityStack extends Stack {
  public readonly dashboard: cloudwatch.Dashboard;

  constructor(scope: Construct, id: string, props: ObservabilityStackProps) {
    super(scope, id, props);

    const {
      ecsClusterName,
      apiServiceName,
      workerServiceName,
      dlq,
      analyticsQueue,
    } = props;

    const namespace = 'UrlShortener';

    // ============================
    // Custom Metrics
    // ============================

    const redirectLatencyP50 = new cloudwatch.Metric({
      namespace,
      metricName: 'RedirectLatency',
      statistic: 'p50',
      period: Duration.minutes(1),
      label: 'Redirect Latency P50',
    });

    const redirectLatencyP95 = new cloudwatch.Metric({
      namespace,
      metricName: 'RedirectLatency',
      statistic: 'p95',
      period: Duration.minutes(1),
      label: 'Redirect Latency P95',
    });

    const redirectLatencyP99 = new cloudwatch.Metric({
      namespace,
      metricName: 'RedirectLatency',
      statistic: 'p99',
      period: Duration.minutes(1),
      label: 'Redirect Latency P99',
    });

    const cacheHitRate = new cloudwatch.Metric({
      namespace,
      metricName: 'CacheHitRate',
      statistic: 'Average',
      period: Duration.minutes(1),
      label: 'Cache Hit Rate (%)',
    });

    const cacheMissRate = new cloudwatch.Metric({
      namespace,
      metricName: 'CacheMissRate',
      statistic: 'Average',
      period: Duration.minutes(1),
      label: 'Cache Miss Rate (%)',
    });

    const urlsCreated = new cloudwatch.Metric({
      namespace,
      metricName: 'UrlsCreated',
      statistic: 'Sum',
      period: Duration.minutes(1),
      label: 'URLs Created',
    });

    const clicksProcessed = new cloudwatch.Metric({
      namespace,
      metricName: 'ClicksProcessed',
      statistic: 'Sum',
      period: Duration.minutes(1),
      label: 'Clicks Processed',
    });

    // ============================
    // ECS Metrics
    // ============================

    const apiCpuUtilization = new cloudwatch.Metric({
      namespace: 'AWS/ECS',
      metricName: 'CPUUtilization',
      dimensionsMap: {
        ClusterName: ecsClusterName,
        ServiceName: apiServiceName,
      },
      statistic: 'Average',
      period: Duration.minutes(1),
      label: 'API CPU %',
    });

    const apiMemoryUtilization = new cloudwatch.Metric({
      namespace: 'AWS/ECS',
      metricName: 'MemoryUtilization',
      dimensionsMap: {
        ClusterName: ecsClusterName,
        ServiceName: apiServiceName,
      },
      statistic: 'Average',
      period: Duration.minutes(1),
      label: 'API Memory %',
    });

    const workerCpuUtilization = new cloudwatch.Metric({
      namespace: 'AWS/ECS',
      metricName: 'CPUUtilization',
      dimensionsMap: {
        ClusterName: ecsClusterName,
        ServiceName: workerServiceName,
      },
      statistic: 'Average',
      period: Duration.minutes(1),
      label: 'Worker CPU %',
    });

    const workerMemoryUtilization = new cloudwatch.Metric({
      namespace: 'AWS/ECS',
      metricName: 'MemoryUtilization',
      dimensionsMap: {
        ClusterName: ecsClusterName,
        ServiceName: workerServiceName,
      },
      statistic: 'Average',
      period: Duration.minutes(1),
      label: 'Worker Memory %',
    });

    // ============================
    // SQS Metrics
    // ============================

    const sqsDepth = analyticsQueue.metricApproximateNumberOfMessagesVisible({
      period: Duration.minutes(1),
      statistic: 'Average',
      label: 'SQS Queue Depth',
    });

    const dlqDepth = dlq.metricApproximateNumberOfMessagesVisible({
      period: Duration.minutes(1),
      statistic: 'Sum',
      label: 'DLQ Depth',
    });

    // ============================
    // Dashboard
    // ============================

    this.dashboard = new cloudwatch.Dashboard(this, 'UrlShortenerDashboard', {
      dashboardName: 'url-shortener',
      periodOverride: cloudwatch.PeriodOverride.AUTO,
    });

    // Row 1: Redirect Latency
    this.dashboard.addWidgets(
      new cloudwatch.GraphWidget({
        title: 'Redirect Latency (ms)',
        width: 12,
        height: 6,
        left: [redirectLatencyP50, redirectLatencyP95, redirectLatencyP99],
        leftYAxis: { label: 'Milliseconds', showUnits: false },
      }),
      new cloudwatch.GraphWidget({
        title: 'Cache Hit / Miss Rate',
        width: 12,
        height: 6,
        left: [cacheHitRate, cacheMissRate],
        leftYAxis: { label: 'Percentage', showUnits: false },
      }),
    );

    // Row 2: Business Metrics
    this.dashboard.addWidgets(
      new cloudwatch.GraphWidget({
        title: 'URLs Created',
        width: 12,
        height: 6,
        left: [urlsCreated],
      }),
      new cloudwatch.GraphWidget({
        title: 'Clicks Processed',
        width: 12,
        height: 6,
        left: [clicksProcessed],
      }),
    );

    // Row 3: ECS
    this.dashboard.addWidgets(
      new cloudwatch.GraphWidget({
        title: 'ECS CPU Utilization',
        width: 12,
        height: 6,
        left: [apiCpuUtilization, workerCpuUtilization],
        leftYAxis: { label: 'Percent', showUnits: false, max: 100 },
      }),
      new cloudwatch.GraphWidget({
        title: 'ECS Memory Utilization',
        width: 12,
        height: 6,
        left: [apiMemoryUtilization, workerMemoryUtilization],
        leftYAxis: { label: 'Percent', showUnits: false, max: 100 },
      }),
    );

    // Row 4: SQS
    this.dashboard.addWidgets(
      new cloudwatch.GraphWidget({
        title: 'SQS Queue Depth',
        width: 12,
        height: 6,
        left: [sqsDepth],
      }),
      new cloudwatch.GraphWidget({
        title: 'Dead Letter Queue Depth',
        width: 12,
        height: 6,
        left: [dlqDepth],
      }),
    );

    // ============================
    // Alarms
    // ============================

    // Alarm: P99 redirect latency > 500ms
    new cloudwatch.Alarm(this, 'RedirectLatencyP99Alarm', {
      alarmName: 'url-shortener-redirect-latency-p99',
      alarmDescription: 'Redirect P99 latency exceeds 500ms',
      metric: redirectLatencyP99,
      threshold: 500,
      evaluationPeriods: 3,
      datapointsToAlarm: 2,
      comparisonOperator: cloudwatch.ComparisonOperator.GREATER_THAN_THRESHOLD,
      treatMissingData: cloudwatch.TreatMissingData.NOT_BREACHING,
    });

    // Alarm: DLQ messages > 0
    new cloudwatch.Alarm(this, 'DlqAlarm', {
      alarmName: 'url-shortener-dlq-messages',
      alarmDescription: 'Messages detected in the dead-letter queue',
      metric: dlqDepth,
      threshold: 0,
      evaluationPeriods: 1,
      datapointsToAlarm: 1,
      comparisonOperator: cloudwatch.ComparisonOperator.GREATER_THAN_THRESHOLD,
      treatMissingData: cloudwatch.TreatMissingData.NOT_BREACHING,
    });

    // Alarm: Cache miss rate > 30%
    new cloudwatch.Alarm(this, 'CacheMissRateAlarm', {
      alarmName: 'url-shortener-cache-miss-rate',
      alarmDescription: 'Cache miss rate exceeds 30%',
      metric: cacheMissRate,
      threshold: 30,
      evaluationPeriods: 5,
      datapointsToAlarm: 3,
      comparisonOperator: cloudwatch.ComparisonOperator.GREATER_THAN_THRESHOLD,
      treatMissingData: cloudwatch.TreatMissingData.NOT_BREACHING,
    });
  }
}
