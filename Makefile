.PHONY: install dev localstack lint lint-fix typecheck test test-integration test-e2e test-all build up down cdk-synth cdk-deploy cdk-destroy clean

install:
	npm ci

dev:
	docker-compose -f docker/docker-compose.yml up -d localstack localstack-init redis otel-collector
	@sleep 5
	APP_MODE=all USE_LOCALSTACK=true PORT=8000 \
	SQS_ANALYTICS_QUEUE_URL=http://localhost:4566/000000000000/url-analytics \
	LOCALSTACK_ENDPOINT=http://localhost:4566 \
	npm run start:dev

localstack:
	docker-compose -f docker/docker-compose.yml up -d localstack localstack-init redis

lint:
	npm run lint

lint-fix:
	npm run format

typecheck:
	npx tsc --noEmit

test:
	npx jest --testPathPattern=unit --verbose

test-integration:
	npx jest --testPathPattern=integration --verbose

test-e2e:
	npx jest --config ./test/jest-e2e.json --verbose

test-all:
	npx jest --coverage

build:
	docker build -f docker/Dockerfile -t url-shortener:local .

up:
	docker-compose -f docker/docker-compose.yml up --build

down:
	docker-compose -f docker/docker-compose.yml down

cdk-synth:
	cd infra/cdk && npm ci && npx cdk synth

cdk-deploy:
	cd infra/cdk && npx cdk deploy --all --require-approval never

cdk-destroy:
	cd infra/cdk && npx cdk destroy --all

clean:
	rm -rf dist/ node_modules/ coverage/ .nest/
