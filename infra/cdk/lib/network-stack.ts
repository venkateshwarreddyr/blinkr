import { Stack, StackProps } from 'aws-cdk-lib';
import { Construct } from 'constructs';
import * as ec2 from 'aws-cdk-lib/aws-ec2';

export class NetworkStack extends Stack {
  public readonly vpc: ec2.Vpc;
  public readonly albSg: ec2.SecurityGroup;
  public readonly ecsSg: ec2.SecurityGroup;
  public readonly cacheSg: ec2.SecurityGroup;

  constructor(scope: Construct, id: string, props?: StackProps) {
    super(scope, id, props);

    // --- VPC ---
    this.vpc = new ec2.Vpc(this, 'UrlShortenerVpc', {
      vpcName: 'url-shortener-vpc',
      maxAzs: 3,
      natGateways: 2,
      subnetConfiguration: [
        {
          cidrMask: 24,
          name: 'Public',
          subnetType: ec2.SubnetType.PUBLIC,
        },
        {
          cidrMask: 24,
          name: 'Private',
          subnetType: ec2.SubnetType.PRIVATE_WITH_EGRESS,
        },
        {
          cidrMask: 24,
          name: 'Isolated',
          subnetType: ec2.SubnetType.PRIVATE_ISOLATED,
        },
      ],
    });

    // --- Security Groups ---

    // ALB security group: allow inbound HTTP/HTTPS from anywhere
    this.albSg = new ec2.SecurityGroup(this, 'AlbSg', {
      vpc: this.vpc,
      securityGroupName: 'url-shortener-alb-sg',
      description: 'Security group for the Application Load Balancer',
      allowAllOutbound: true,
    });
    this.albSg.addIngressRule(
      ec2.Peer.anyIpv4(),
      ec2.Port.tcp(80),
      'Allow HTTP from anywhere',
    );
    this.albSg.addIngressRule(
      ec2.Peer.anyIpv4(),
      ec2.Port.tcp(443),
      'Allow HTTPS from anywhere',
    );

    // ECS security group: allow inbound from ALB on port 8000
    this.ecsSg = new ec2.SecurityGroup(this, 'EcsSg', {
      vpc: this.vpc,
      securityGroupName: 'url-shortener-ecs-sg',
      description: 'Security group for ECS Fargate tasks',
      allowAllOutbound: true,
    });
    this.ecsSg.addIngressRule(
      this.albSg,
      ec2.Port.tcp(8000),
      'Allow traffic from ALB on port 8000',
    );

    // Cache security group: allow inbound from ECS on Redis port 6379
    this.cacheSg = new ec2.SecurityGroup(this, 'CacheSg', {
      vpc: this.vpc,
      securityGroupName: 'url-shortener-cache-sg',
      description: 'Security group for ElastiCache Redis',
      allowAllOutbound: false,
    });
    this.cacheSg.addIngressRule(
      this.ecsSg,
      ec2.Port.tcp(6379),
      'Allow Redis traffic from ECS tasks',
    );
  }
}
