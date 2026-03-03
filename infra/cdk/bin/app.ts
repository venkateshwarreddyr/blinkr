#!/usr/bin/env node
import 'source-map-support/register';
import { App } from 'aws-cdk-lib';
import { NetworkStack } from '../lib/network-stack';
import { StorageStack } from '../lib/storage-stack';
import { CacheStack } from '../lib/cache-stack';
import { QueueStack } from '../lib/queue-stack';
import { ComputeStack } from '../lib/compute-stack';
import { CdnStack } from '../lib/cdn-stack';
import { ObservabilityStack } from '../lib/observability-stack';

const app = new App();

const env = {
  account: process.env.CDK_DEFAULT_ACCOUNT,
  region: process.env.CDK_DEFAULT_REGION ?? 'us-east-1',
};

// --- Foundation stacks (no dependencies) ---

const networkStack = new NetworkStack(app, 'UrlShortenerNetwork', { env });

const storageStack = new StorageStack(app, 'UrlShortenerStorage', { env });

// --- Data-layer stacks (depend on network) ---

const cacheStack = new CacheStack(app, 'UrlShortenerCache', {
  env,
  vpc: networkStack.vpc,
  cacheSg: networkStack.cacheSg,
});
cacheStack.addDependency(networkStack);

const queueStack = new QueueStack(app, 'UrlShortenerQueue', { env });

// --- Compute stack (depends on network, storage, cache, queue) ---

const computeStack = new ComputeStack(app, 'UrlShortenerCompute', {
  env,
  vpc: networkStack.vpc,
  albSg: networkStack.albSg,
  ecsSg: networkStack.ecsSg,
  urlsTable: storageStack.urlsTable,
  analyticsTable: storageStack.analyticsTable,
  redisReplicationGroup: cacheStack.replicationGroup,
  redisPort: cacheStack.redisPort,
  analyticsQueue: queueStack.analyticsQueue,
});
computeStack.addDependency(networkStack);
computeStack.addDependency(storageStack);
computeStack.addDependency(cacheStack);
computeStack.addDependency(queueStack);

// --- CDN stack (depends on compute for ALB) ---

const cdnStack = new CdnStack(app, 'UrlShortenerCdn', {
  env,
  alb: computeStack.alb,
});
cdnStack.addDependency(computeStack);

// --- Observability stack (depends on compute and queue for metrics) ---

const observabilityStack = new ObservabilityStack(app, 'UrlShortenerObservability', {
  env,
  ecsClusterName: computeStack.cluster.clusterName,
  apiServiceName: computeStack.apiServiceName,
  workerServiceName: computeStack.workerServiceName,
  dlq: queueStack.deadLetterQueue,
  analyticsQueue: queueStack.analyticsQueue,
});
observabilityStack.addDependency(computeStack);
observabilityStack.addDependency(queueStack);

app.synth();
