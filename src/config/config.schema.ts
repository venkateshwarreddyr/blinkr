import * as Joi from 'joi';

export const configValidationSchema = Joi.object({
  APP_MODE: Joi.string().valid('api', 'worker', 'all').default('api'),
  PORT: Joi.number().integer().default(8000),
  HOST: Joi.string().default('0.0.0.0'),

  AWS_REGION: Joi.string().default('us-east-1'),
  DYNAMODB_URLS_TABLE: Joi.string().default('url-shortener-urls'),
  DYNAMODB_ANALYTICS_TABLE: Joi.string().default('url-shortener-analytics'),
  SQS_ANALYTICS_QUEUE_URL: Joi.string().required(),

  REDIS_NODES: Joi.string().default('localhost:6379'),
  HASH_RING_REPLICAS: Joi.number().integer().default(150),

  L1_CACHE_MAX_SIZE: Joi.number().integer().default(10000),
  L1_CACHE_TTL_SECONDS: Joi.number().integer().default(300),
  L2_CACHE_TTL_SECONDS: Joi.number().integer().default(3600),

  BASE_URL: Joi.string().default('https://short.example.com'),
  SHORT_CODE_LENGTH: Joi.number().integer().default(7),
  DEFAULT_EXPIRY_DAYS: Joi.number().integer().default(365),

  OTLP_ENDPOINT: Joi.string().default('http://localhost:4318'),
  SERVICE_NAME: Joi.string().default('url-shortener'),
  SERVICE_VERSION: Joi.string().default('1.0.0'),
  ENVIRONMENT: Joi.string().default('development'),

  USE_LOCALSTACK: Joi.boolean().default(false),
  LOCALSTACK_ENDPOINT: Joi.string().default('http://localhost:4566'),
});
