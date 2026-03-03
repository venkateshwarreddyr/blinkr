import { Stack, StackProps, Duration } from 'aws-cdk-lib';
import { Construct } from 'constructs';
import * as ec2 from 'aws-cdk-lib/aws-ec2';
import * as ecs from 'aws-cdk-lib/aws-ecs';
import * as ecr from 'aws-cdk-lib/aws-ecr';
import * as iam from 'aws-cdk-lib/aws-iam';
import * as elbv2 from 'aws-cdk-lib/aws-elasticloadbalancingv2';
import * as logs from 'aws-cdk-lib/aws-logs';
import * as dynamodb from 'aws-cdk-lib/aws-dynamodb';
import * as sqs from 'aws-cdk-lib/aws-sqs';
import * as elasticache from 'aws-cdk-lib/aws-elasticache';
import * as appscaling from 'aws-cdk-lib/aws-applicationautoscaling';

export interface ComputeStackProps extends StackProps {
  vpc: ec2.Vpc;
  albSg: ec2.SecurityGroup;
  ecsSg: ec2.SecurityGroup;
  urlsTable: dynamodb.Table;
  analyticsTable: dynamodb.Table;
  redisReplicationGroup: elasticache.CfnReplicationGroup;
  redisPort: number;
  analyticsQueue: sqs.Queue;
}

export class ComputeStack extends Stack {
  public readonly cluster: ecs.Cluster;
  public readonly alb: elbv2.ApplicationLoadBalancer;
  public readonly apiServiceName: string;
  public readonly workerServiceName: string;

  constructor(scope: Construct, id: string, props: ComputeStackProps) {
    super(scope, id, props);

    const {
      vpc,
      albSg,
      ecsSg,
      urlsTable,
      analyticsTable,
      redisReplicationGroup,
      redisPort,
      analyticsQueue,
    } = props;

    // --- ECR Repository ---
    const repository = new ecr.Repository(this, 'UrlShortenerRepo', {
      repositoryName: 'url-shortener',
      imageScanOnPush: true,
      lifecycleRules: [
        {
          maxImageCount: 20,
          description: 'Keep last 20 images',
        },
      ],
    });

    // --- ECS Cluster ---
    this.cluster = new ecs.Cluster(this, 'UrlShortenerCluster', {
      clusterName: 'url-shortener',
      vpc,
      containerInsights: true,
    });

    // --- Shared Task Execution Role ---
    const executionRole = new iam.Role(this, 'TaskExecutionRole', {
      roleName: 'url-shortener-task-execution',
      assumedBy: new iam.ServicePrincipal('ecs-tasks.amazonaws.com'),
      managedPolicies: [
        iam.ManagedPolicy.fromAwsManagedPolicyName(
          'service-role/AmazonECSTaskExecutionRolePolicy',
        ),
      ],
    });

    // --- Shared Task Role ---
    const taskRole = new iam.Role(this, 'TaskRole', {
      roleName: 'url-shortener-task',
      assumedBy: new iam.ServicePrincipal('ecs-tasks.amazonaws.com'),
    });

    // SQS permissions
    analyticsQueue.grantSendMessages(taskRole);
    analyticsQueue.grantConsumeMessages(taskRole);

    // DynamoDB permissions
    urlsTable.grantReadWriteData(taskRole);
    analyticsTable.grantReadWriteData(taskRole);

    // Secrets Manager permissions
    taskRole.addToPolicy(
      new iam.PolicyStatement({
        effect: iam.Effect.ALLOW,
        actions: [
          'secretsmanager:GetSecretValue',
          'secretsmanager:DescribeSecret',
        ],
        resources: [
          `arn:aws:secretsmanager:${this.region}:${this.account}:secret:url-shortener/*`,
        ],
      }),
    );

    // X-Ray permissions
    taskRole.addToPolicy(
      new iam.PolicyStatement({
        effect: iam.Effect.ALLOW,
        actions: [
          'xray:PutTraceSegments',
          'xray:PutTelemetryRecords',
          'xray:GetSamplingRules',
          'xray:GetSamplingTargets',
          'xray:GetSamplingStatisticSummaries',
        ],
        resources: ['*'],
      }),
    );

    // CloudWatch metrics permissions
    taskRole.addToPolicy(
      new iam.PolicyStatement({
        effect: iam.Effect.ALLOW,
        actions: ['cloudwatch:PutMetricData'],
        resources: ['*'],
      }),
    );

    // --- Shared environment variables ---
    const redisEndpoint = redisReplicationGroup.attrPrimaryEndPointAddress;
    const sharedEnvironment: Record<string, string> = {
      NODE_ENV: 'production',
      DYNAMODB_URLS_TABLE: urlsTable.tableName,
      DYNAMODB_ANALYTICS_TABLE: analyticsTable.tableName,
      REDIS_HOST: redisEndpoint,
      REDIS_PORT: String(redisPort),
      REDIS_TLS: 'true',
      SQS_ANALYTICS_QUEUE_URL: analyticsQueue.queueUrl,
      AWS_REGION: this.region,
    };

    // --- Log groups ---
    const apiLogGroup = new logs.LogGroup(this, 'ApiLogGroup', {
      logGroupName: '/ecs/url-shortener/api',
      retention: logs.RetentionDays.ONE_MONTH,
    });

    const workerLogGroup = new logs.LogGroup(this, 'WorkerLogGroup', {
      logGroupName: '/ecs/url-shortener/worker',
      retention: logs.RetentionDays.ONE_MONTH,
    });

    // --- API Task Definition ---
    const apiTaskDef = new ecs.FargateTaskDefinition(this, 'ApiTaskDef', {
      family: 'url-shortener-api',
      cpu: 512,
      memoryLimitMiB: 1024,
      executionRole,
      taskRole,
    });

    apiTaskDef.addContainer('api', {
      containerName: 'url-shortener-api',
      image: ecs.ContainerImage.fromEcrRepository(repository, 'latest'),
      portMappings: [{ containerPort: 8000, protocol: ecs.Protocol.TCP }],
      environment: {
        ...sharedEnvironment,
        APP_MODE: 'api',
        PORT: '8000',
      },
      logging: ecs.LogDrivers.awsLogs({
        logGroup: apiLogGroup,
        streamPrefix: 'api',
      }),
      healthCheck: {
        command: ['CMD-SHELL', 'curl -f http://localhost:8000/health || exit 1'],
        interval: Duration.seconds(30),
        timeout: Duration.seconds(5),
        retries: 3,
        startPeriod: Duration.seconds(60),
      },
    });

    // --- Worker Task Definition ---
    const workerTaskDef = new ecs.FargateTaskDefinition(this, 'WorkerTaskDef', {
      family: 'url-shortener-worker',
      cpu: 256,
      memoryLimitMiB: 512,
      executionRole,
      taskRole,
    });

    workerTaskDef.addContainer('worker', {
      containerName: 'url-shortener-worker',
      image: ecs.ContainerImage.fromEcrRepository(repository, 'latest'),
      environment: {
        ...sharedEnvironment,
        APP_MODE: 'worker',
      },
      logging: ecs.LogDrivers.awsLogs({
        logGroup: workerLogGroup,
        streamPrefix: 'worker',
      }),
    });

    // --- Application Load Balancer ---
    this.alb = new elbv2.ApplicationLoadBalancer(this, 'Alb', {
      loadBalancerName: 'url-shortener-alb',
      vpc,
      internetFacing: true,
      securityGroup: albSg,
      vpcSubnets: { subnetType: ec2.SubnetType.PUBLIC },
    });

    const targetGroup = new elbv2.ApplicationTargetGroup(this, 'ApiTargetGroup', {
      targetGroupName: 'url-shortener-api-tg',
      vpc,
      port: 8000,
      protocol: elbv2.ApplicationProtocol.HTTP,
      targetType: elbv2.TargetType.IP,
      healthCheck: {
        path: '/health',
        interval: Duration.seconds(30),
        timeout: Duration.seconds(5),
        healthyThresholdCount: 2,
        unhealthyThresholdCount: 3,
        healthyHttpCodes: '200',
      },
      deregistrationDelay: Duration.seconds(30),
    });

    this.alb.addListener('HttpListener', {
      port: 80,
      protocol: elbv2.ApplicationProtocol.HTTP,
      defaultTargetGroups: [targetGroup],
    });

    // --- API Fargate Service ---
    this.apiServiceName = 'url-shortener-api';
    const apiService = new ecs.FargateService(this, 'ApiService', {
      serviceName: this.apiServiceName,
      cluster: this.cluster,
      taskDefinition: apiTaskDef,
      desiredCount: 2,
      securityGroups: [ecsSg],
      vpcSubnets: { subnetType: ec2.SubnetType.PRIVATE_WITH_EGRESS },
      assignPublicIp: false,
      circuitBreaker: { rollback: true },
      minHealthyPercent: 100,
      maxHealthyPercent: 200,
    });

    apiService.attachToApplicationTargetGroup(targetGroup);

    // API auto-scaling: CPU-based, 2-20 tasks
    const apiScaling = apiService.autoScaleTaskCount({
      minCapacity: 2,
      maxCapacity: 20,
    });
    apiScaling.scaleOnCpuUtilization('ApiCpuScaling', {
      targetUtilizationPercent: 60,
      scaleInCooldown: Duration.seconds(120),
      scaleOutCooldown: Duration.seconds(60),
    });

    // --- Worker Fargate Service ---
    this.workerServiceName = 'url-shortener-worker';
    const workerService = new ecs.FargateService(this, 'WorkerService', {
      serviceName: this.workerServiceName,
      cluster: this.cluster,
      taskDefinition: workerTaskDef,
      desiredCount: 1,
      securityGroups: [ecsSg],
      vpcSubnets: { subnetType: ec2.SubnetType.PRIVATE_WITH_EGRESS },
      assignPublicIp: false,
      circuitBreaker: { rollback: true },
    });

    // Worker auto-scaling: SQS queue depth, 1-5 tasks
    const workerScaling = workerService.autoScaleTaskCount({
      minCapacity: 1,
      maxCapacity: 5,
    });

    workerScaling.scaleOnMetric('WorkerQueueDepthScaling', {
      metric: analyticsQueue.metricApproximateNumberOfMessagesVisible({
        period: Duration.seconds(60),
        statistic: 'Average',
      }),
      scalingSteps: [
        { upper: 0, change: -1 },
        { lower: 100, change: +1 },
        { lower: 500, change: +2 },
        { lower: 2000, change: +3 },
      ],
      adjustmentType: appscaling.AdjustmentType.CHANGE_IN_CAPACITY,
      cooldown: Duration.seconds(120),
    });
  }
}
