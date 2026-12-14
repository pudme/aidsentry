import * as cdk from "aws-cdk-lib";
import * as apigwv2 from "aws-cdk-lib/aws-apigatewayv2";
import * as certificatemanager from "aws-cdk-lib/aws-certificatemanager";
import * as cloudfront from "aws-cdk-lib/aws-cloudfront";
import * as origins from "aws-cdk-lib/aws-cloudfront-origins";
import * as cognito from "aws-cdk-lib/aws-cognito";
import * as route53 from "aws-cdk-lib/aws-route53";
import * as route53_targets from "aws-cdk-lib/aws-route53-targets";
import * as s3 from "aws-cdk-lib/aws-s3";
import * as s3deploy from "aws-cdk-lib/aws-s3-deployment";
import * as ssm from "aws-cdk-lib/aws-ssm";
import { NagSuppressions } from "cdk-nag";
import type { Construct } from "constructs";
import type { StageConfig } from "../config/types.js";

export interface WebStackProps extends cdk.StackProps {
  config: StageConfig;
  /** Shared CMK from DataStack for web asset encryption. */
  encryptionKey: import("aws-cdk-lib/aws-kms").IKey;
  httpApi: apigwv2.IHttpApi;
  userPool: cognito.IUserPool;
  userPoolClient: cognito.IUserPoolClient;
  userPoolDomain: cognito.IUserPoolDomain;
  certificate?: certificatemanager.ICertificate;
  appUrlParamName: string;
  supportEmailParamName: string;
}

export class WebStack extends cdk.Stack {
  readonly distribution: cloudfront.Distribution;
  readonly webBucket: s3.Bucket;

  constructor(scope: Construct, id: string, props: WebStackProps) {
    super(scope, id, props);
    const { config } = props;
    const hasDomain = Boolean(config.appDomain && config.hostedZoneId && props.certificate);
    const isProd = config.stage === "prod";

    this.webBucket = new s3.Bucket(this, "WebBucket", {
      encryption: s3.BucketEncryption.KMS,
      encryptionKey: props.encryptionKey,
      blockPublicAccess: s3.BlockPublicAccess.BLOCK_ALL,
      enforceSSL: true,
      versioned: true,
      removalPolicy: isProd ? cdk.RemovalPolicy.RETAIN : cdk.RemovalPolicy.DESTROY,
      autoDeleteObjects: !isProd,
    });
    NagSuppressions.addResourceSuppressions(
      this.webBucket,
      [
        {
          id: "AwsSolutions-S1",
          reason: "Access logging deferred for cheap-by-default; enable before production cutover.",
        },
      ],
      true,
    );

    const cognitoOrigin = props.userPoolDomain.domainName
      ? `https://${props.userPoolDomain.domainName}`
      : "https://*.auth.us-east-1.amazoncognito.com";

    const csp = [
      "default-src 'self'",
      "base-uri 'self'",
      "frame-ancestors 'none'",
      "object-src 'none'",
      "img-src 'self' data:",
      "style-src 'self' 'unsafe-inline'",
      "script-src 'self'",
      `connect-src 'self' https://api.stripe.com ${cognitoOrigin}`,
      "form-action 'self'",
    ].join("; ");

    const headers = new cloudfront.ResponseHeadersPolicy(this, "SecurityHeaders", {
      securityHeadersBehavior: {
        contentTypeOptions: { override: true },
        frameOptions: { frameOption: cloudfront.HeadersFrameOption.DENY, override: true },
        referrerPolicy: {
          referrerPolicy: cloudfront.HeadersReferrerPolicy.STRICT_ORIGIN_WHEN_CROSS_ORIGIN,
          override: true,
        },
        ...(hasDomain
          ? {
              strictTransportSecurity: {
                accessControlMaxAge: cdk.Duration.days(365),
                includeSubdomains: true,
                override: true,
              },
            }
          : {}),
        contentSecurityPolicy: { contentSecurityPolicy: csp, override: true },
      },
      customHeadersBehavior: {
        customHeaders: [
          {
            header: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=()",
            override: true,
          },
        ],
      },
    });

    const apiDomain = cdk.Fn.select(2, cdk.Fn.split("/", props.httpApi.apiEndpoint));

    // CloudFront only forwards Authorization when it is in the cache key, and a cache key with
    // headers needs maxTtl > 0. Default TTL 0 plus the API's `Cache-Control: no-store` keeps
    // every response uncached.
    const apiCachePolicy = new cloudfront.CachePolicy(this, "ApiCachePolicy", {
      comment:
        "AidSentry /api/*: forward Authorization + query, never cache (origin sends no-store)",
      minTtl: cdk.Duration.seconds(0),
      defaultTtl: cdk.Duration.seconds(0),
      maxTtl: cdk.Duration.seconds(1),
      headerBehavior: cloudfront.CacheHeaderBehavior.allowList("Authorization"),
      queryStringBehavior: cloudfront.CacheQueryStringBehavior.all(),
      cookieBehavior: cloudfront.CacheCookieBehavior.none(),
    });

    // Allowlist (not "all viewer"): CloudFront-Viewer-Address is set by CloudFront itself and is
    // the only client IP the API trusts. Host is excluded so API Gateway sees its own hostname.
    const apiOriginRequestPolicy = new cloudfront.OriginRequestPolicy(
      this,
      "ApiOriginRequestPolicy",
      {
        comment: "AidSentry /api/*: viewer IP via CloudFront-Viewer-Address",
        headerBehavior: cloudfront.OriginRequestHeaderBehavior.allowList(
          "CloudFront-Viewer-Address",
          "Content-Type",
          "Accept",
          "Origin",
          "Referer",
          "Sec-Fetch-Site",
          "Stripe-Signature",
          "User-Agent",
        ),
        queryStringBehavior: cloudfront.OriginRequestQueryStringBehavior.none(),
        cookieBehavior: cloudfront.OriginRequestCookieBehavior.none(),
      },
    );

    this.distribution = new cloudfront.Distribution(this, "Distribution", {
      defaultBehavior: {
        origin: origins.S3BucketOrigin.withOriginAccessControl(this.webBucket),
        viewerProtocolPolicy: cloudfront.ViewerProtocolPolicy.REDIRECT_TO_HTTPS,
        responseHeadersPolicy: headers,
        compress: true,
      },
      additionalBehaviors: {
        "/api/*": {
          origin: new origins.HttpOrigin(apiDomain, {
            protocolPolicy: cloudfront.OriginProtocolPolicy.HTTPS_ONLY,
          }),
          viewerProtocolPolicy: cloudfront.ViewerProtocolPolicy.REDIRECT_TO_HTTPS,
          allowedMethods: cloudfront.AllowedMethods.ALLOW_ALL,
          cachePolicy: apiCachePolicy,
          originRequestPolicy: apiOriginRequestPolicy,
          responseHeadersPolicy: headers,
        },
      },
      defaultRootObject: "index.html",
      errorResponses: [
        { httpStatus: 403, responseHttpStatus: 200, responsePagePath: "/index.html" },
        { httpStatus: 404, responseHttpStatus: 200, responsePagePath: "/index.html" },
      ],
      minimumProtocolVersion: cloudfront.SecurityPolicyProtocol.TLS_V1_2_2021,
      ...(hasDomain && props.certificate && config.appDomain
        ? {
            domainNames: [config.appDomain, `www.${config.appDomain}`],
            certificate: props.certificate,
          }
        : {}),
    });

    const appUrl =
      hasDomain && config.appDomain
        ? `https://${config.appDomain}`
        : `https://${this.distribution.distributionDomainName}`;

    new ssm.StringParameter(this, "AppUrlParam", {
      parameterName: props.appUrlParamName,
      stringValue: appUrl,
      description: "Public app URL (custom domain or CloudFront)",
    });

    const supportEmail = ssm.StringParameter.valueForStringParameter(
      this,
      props.supportEmailParamName,
    );

    const configJson = {
      mode: "aws",
      apiUrl: "/api",
      authProvider: "cognito",
      cognitoUserPoolId: props.userPool.userPoolId,
      cognitoClientId: props.userPoolClient.userPoolClientId,
      cognitoDomain: props.userPoolDomain.domainName,
      stripePublishableKey: "",
      appUrl,
      brandName: "AidSentry",
      supportEmail,
    };

    new s3deploy.BucketDeployment(this, "ConfigDeployment", {
      destinationBucket: this.webBucket,
      sources: [s3deploy.Source.jsonData("config.json", configJson)],
      distribution: this.distribution,
      distributionPaths: ["/config.json"],
    });

    if (hasDomain && config.appDomain && config.hostedZoneId) {
      const zone = route53.HostedZone.fromHostedZoneAttributes(this, "Zone", {
        hostedZoneId: config.hostedZoneId,
        zoneName: config.appDomain,
      });
      new route53.ARecord(this, "ApexAlias", {
        zone,
        recordName: config.appDomain,
        target: route53.RecordTarget.fromAlias(
          new route53_targets.CloudFrontTarget(this.distribution),
        ),
      });
      new route53.ARecord(this, "WwwAlias", {
        zone,
        recordName: `www.${config.appDomain}`,
        target: route53.RecordTarget.fromAlias(
          new route53_targets.CloudFrontTarget(this.distribution),
        ),
      });
    }

    NagSuppressions.addResourceSuppressions(
      this.distribution,
      [
        {
          id: "AwsSolutions-CFR1",
          reason: "Geo restrictions omitted for a US Title IV SaaS; enable if compliance requires.",
        },
        {
          id: "AwsSolutions-CFR2",
          reason: "WAF is behind enableWaf flag (off by default for cost).",
        },
        {
          id: "AwsSolutions-CFR3",
          reason: "Access logging deferred to first-deploy checklist for cost control.",
        },
        {
          id: "AwsSolutions-CFR4",
          reason:
            "Without a custom domain the CloudFront default cert is used; TLS 1.2+ enforced when certificate is present.",
        },
      ],
      true,
    );

    NagSuppressions.addStackSuppressions(this, [
      {
        id: "AwsSolutions-IAM4",
        reason:
          "BucketDeployment custom resource uses the AWS-managed basic Lambda execution role.",
      },
      {
        id: "AwsSolutions-IAM5",
        reason:
          "BucketDeployment needs object/* and CDK asset bucket wildcards to sync static config.json.",
      },
      {
        id: "AwsSolutions-L1",
        reason: "BucketDeployment custom resource runtime is owned by CDK.",
      },
    ]);
  }
}
