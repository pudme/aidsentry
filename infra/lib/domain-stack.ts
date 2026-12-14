import * as cdk from "aws-cdk-lib";
import * as certificatemanager from "aws-cdk-lib/aws-certificatemanager";
import * as route53 from "aws-cdk-lib/aws-route53";
import * as ses from "aws-cdk-lib/aws-ses";
import type { Construct } from "constructs";
import type { StageConfig } from "../config/types.js";

export interface DomainStackProps extends cdk.StackProps {
  config: StageConfig;
}

/**
 * Created only when APP_DOMAIN + HOSTED_ZONE_ID are set.
 * Produces ACM cert (apex/www/auth), SES domain identity + DKIM/SPF/DMARC.
 */
export class DomainStack extends cdk.Stack {
  readonly certificate: certificatemanager.Certificate;
  readonly hostedZone: route53.IHostedZone;

  constructor(scope: Construct, id: string, props: DomainStackProps) {
    super(scope, id, props);
    const domain = props.config.appDomain;
    const hostedZoneId = props.config.hostedZoneId;
    if (!domain || !hostedZoneId) {
      throw new Error("DomainStack requires appDomain and hostedZoneId");
    }

    this.hostedZone = route53.HostedZone.fromHostedZoneAttributes(this, "Zone", {
      hostedZoneId,
      zoneName: domain,
    });

    this.certificate = new certificatemanager.Certificate(this, "SiteCertificate", {
      domainName: domain,
      subjectAlternativeNames: [`www.${domain}`, `auth.${domain}`],
      validation: certificatemanager.CertificateValidation.fromDns(this.hostedZone),
    });

    const emailIdentity = new ses.CfnEmailIdentity(this, "DomainIdentity", {
      emailIdentity: domain,
      dkimSigningAttributes: {
        nextSigningKeyLength: "RSA_2048_BIT",
      },
      mailFromAttributes: {
        mailFromDomain: `mail.${domain}`,
        behaviorOnMxFailure: "USE_DEFAULT_VALUE",
      },
    });

    const dkimTokens: Array<[string, string]> = [
      [emailIdentity.attrDkimDnsTokenName1, emailIdentity.attrDkimDnsTokenValue1],
      [emailIdentity.attrDkimDnsTokenName2, emailIdentity.attrDkimDnsTokenValue2],
      [emailIdentity.attrDkimDnsTokenName3, emailIdentity.attrDkimDnsTokenValue3],
    ];

    dkimTokens.forEach(([name, value], index) => {
      new route53.CfnRecordSet(this, `Dkim${String(index + 1)}`, {
        hostedZoneId,
        name,
        type: "CNAME",
        ttl: "1800",
        resourceRecords: [value],
      });
    });

    new route53.CfnRecordSet(this, "Spf", {
      hostedZoneId,
      name: domain,
      type: "TXT",
      ttl: "1800",
      resourceRecords: ['"v=spf1 include:amazonses.com ~all"'],
    });

    new route53.CfnRecordSet(this, "Dmarc", {
      hostedZoneId,
      name: `_dmarc.${domain}`,
      type: "TXT",
      ttl: "1800",
      resourceRecords: [`"v=DMARC1; p=quarantine; rua=mailto:dmarc@${domain}"`],
    });

    new route53.CfnRecordSet(this, "MailFromMx", {
      hostedZoneId,
      name: `mail.${domain}`,
      type: "MX",
      ttl: "1800",
      resourceRecords: [`10 feedback-smtp.${this.region}.amazonses.com`],
    });

    new route53.CfnRecordSet(this, "MailFromSpf", {
      hostedZoneId,
      name: `mail.${domain}`,
      type: "TXT",
      ttl: "1800",
      resourceRecords: ['"v=spf1 include:amazonses.com ~all"'],
    });
  }
}
