import { Stack, StackProps } from 'aws-cdk-lib';
import { Construct } from 'constructs';
import * as ec2 from 'aws-cdk-lib/aws-ec2';
import * as elasticache from 'aws-cdk-lib/aws-elasticache';

export interface CacheStackProps extends StackProps {
  vpc: ec2.Vpc;
  cacheSg: ec2.SecurityGroup;
}

export class CacheStack extends Stack {
  public readonly replicationGroup: elasticache.CfnReplicationGroup;
  public readonly redisPort: number = 6379;

  constructor(scope: Construct, id: string, props: CacheStackProps) {
    super(scope, id, props);

    const { vpc, cacheSg } = props;

    // Subnet group using isolated subnets
    const subnetGroup = new elasticache.CfnSubnetGroup(this, 'RedisSubnetGroup', {
      description: 'Subnet group for URL Shortener Redis cluster',
      cacheSubnetGroupName: 'url-shortener-redis-subnets',
      subnetIds: vpc.isolatedSubnets.map((subnet) => subnet.subnetId),
    });

    // Redis replication group: 3-node, multi-AZ, encrypted
    this.replicationGroup = new elasticache.CfnReplicationGroup(this, 'RedisReplicationGroup', {
      replicationGroupDescription: 'URL Shortener Redis cluster',
      engine: 'redis',
      engineVersion: '7.1',
      cacheNodeType: 'cache.r7g.large',
      numCacheClusters: 3,
      automaticFailoverEnabled: true,
      multiAzEnabled: true,
      cacheSubnetGroupName: subnetGroup.cacheSubnetGroupName!,
      securityGroupIds: [cacheSg.securityGroupId],
      port: this.redisPort,
      atRestEncryptionEnabled: true,
      transitEncryptionEnabled: true,
      snapshotRetentionLimit: 7,
      snapshotWindow: '03:00-05:00',
      preferredMaintenanceWindow: 'sun:05:00-sun:07:00',
    });

    this.replicationGroup.addDependency(subnetGroup);
  }
}
