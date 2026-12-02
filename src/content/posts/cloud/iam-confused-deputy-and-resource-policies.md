---
title: "The Confused Deputy Problem in Cloud IAM, With Resource Policies That Close It"
slug: "iam-confused-deputy-and-resource-policies"
description: "How a service with a broad role gets tricked into acting on the wrong resource, and the sts:ExternalId / source ARN patterns that stop it."
publishedAt: "2026-08-22"
updatedAt: "2026-09-16"
category: "Cloud"
tags:
  - Cloud
  - IAM
  - Security
  - AWS
sources:
  - title: "The Confused Deputy Problem"
    publisher: "AWS IAM User Guide"
    url: "https://docs.aws.amazon.com/IAM/latest/UserGuide/confused-deputy.html"
---

A **confused deputy** is a service that has permission to do something powerful, and a caller who tricks it into aiming that power at a target the caller isn't allowed to touch.

Think of a valet with keys to every car in the garage. If anyone can walk up and say "bring me the red one," the valet might hand over someone else's car.

In AWS, this shows up when customers give your SaaS product an IAM role to use. Your service assumes their role to write into *their* bucket. But what if a customer types in a bucket name they don't own? Your service, the deputy, may write there using a role that trusts you.

This isn't theoretical. Cross-account `s3:PutObject` integrations, CloudWatch subscriptions and KMS grants have all had versions of this bug. Least privilege on *your* role isn't enough if that role can be pointed at any ARN a caller types into a form.

## External IDs and source binding

When a customer creates a role that trusts your account, it should also require an **external ID**: a secret value you generated and stored on that customer's record. Your `AssumeRole` call must send it.

Then an attacker who creates a role trusting you, but doesn't know the victim's external ID, can't use your service to reach the victim's resources. That only works if you actually send the ID, *and* the customer's trust policy checks it:

```json
{
  "Effect": "Allow",
  "Principal": { "AWS": "arn:aws:iam::YOUR_SAAS:root" },
  "Action": "sts:AssumeRole",
  "Condition": {
    "StringEquals": { "sts:ExternalId": "tenant-8f3c-..." }
  }
}
```

On resource policies (SNS, S3, EventBridge), the conditions `aws:SourceArn` and `aws:SourceAccount` pin down *which* of your resources is allowed to publish. Without them, anything in your account that can publish to that kind of service might reach a customer's topic.

## Resource policies versus identity policies

- An **identity policy** says what a role can do.
- A **resource policy** says who can use a particular bucket, key or topic.

Confused-deputy bugs live in the gap between them. For example, the identity policy says "`s3:*` on everything" and the resource policy says "allow this service". Tighten both.

Most importantly, build the target ARN from *your own* database (tenant ID → the bucket you provisioned for them), never from a string the client sent.

Logs should record the external ID, the role ARN you assumed and the object key. After an incident, "we assumed something" isn't an explanation.

When you review a multi-tenant AWS integration, ask one question: "If I give you my competitor's bucket ARN, will you write to it?" The only acceptable answer is no, with a pointer to the conditions that make it no.

## An example

1. Your SaaS creates the bucket `arn:aws:s3:::acme-tenant-{id}` and stores `{id}` in your database.
2. When the customer clicks "export", your worker assumes `arn:aws:iam::{customer}:role/AcmeExport`, sending the `ExternalId` from your database.
3. It then calls `PutObject` only to `s3://acme-tenant-{id}/exports/...`.
4. The customer's role trust policy requires that external ID.
5. The bucket policy allows `s3:PutObject` from that specific role ARN, not from everyone.

A penetration test that puts a competitor's bucket name in the API request must fail at *your* validation, before `AssumeRole` is ever called. And it should fail again, because the assumed role is limited to one prefix.

## Common mistakes

- **Guessable external IDs**, such as the tenant's short name.
- **One external ID shared by every customer.**
- **Not sending `ExternalId`** on `AssumeRole` because "the role already trusts us".
- **Resource policies with `Principal: *`** and a condition with a typo in it.
- **A Lambda that takes a target ARN from an SQS message** without tying it to the tenant.
- **Accepting raw role ARNs from users** without binding them to a verified tenant. An attacker points it at a victim's bucket, and because the bucket's policy trusts your service's account, your service copies the data.
- **Trust policies that only check "some AWS account"**, with no source ARN or external ID. For example, a CI role that can assume into production.
- **CloudTrail without linking** `sourceIPAddress` and `userIdentity`, which makes proving what happened after the fact expensive.

Test with a malicious ARN in staging, on purpose.

## When this isn't your problem

- If you never assume roles across accounts, external IDs don't apply. Ordinary least privilege does.
- Don't add external IDs to role hops within one account as a substitute for removing `s3:*`.
- Resource policies are the wrong place for per-user product permissions. Handle those in your app.
- If a partner insists on a role that can write to *any* of their buckets, decline, or isolate that partner in a dedicated AWS account.
- If the resource shouldn't be shared at all, don't write a clever resource policy. Don't share it.
- Never use `"AWS": "*"` and rely on a condition you don't fully understand.
- If you have access keys committed to Git, fix that first. It's a far bigger problem.
- On other clouds, the same idea is "audience plus resource condition". Copy the idea, not the JSON keys.

## Checklist

- Target ARNs come from tenant records you created, not from form fields.
- `AssumeRole` always sends the stored external ID, and trust policies require it.
- Resource policies pin `aws:SourceArn` and `aws:SourceAccount` for publishers.
- CloudTrail can answer: which tenant, which role, which key.
