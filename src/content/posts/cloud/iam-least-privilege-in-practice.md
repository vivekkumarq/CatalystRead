---
title: "IAM Least Privilege in Practice, Not Just in Theory"
slug: "iam-least-privilege-in-practice"
description: "Least privilege is easy to state as a principle and hard to implement well. Here's how to actually scope IAM policies without breaking every deploy."
publishedAt: "2025-10-06"
updatedAt: "2026-09-16"
category: "Cloud"
tags:
  - IAM
  - Security
  - Cloud
  - AWS
---

"Least privilege" means giving each identity only the permissions it really needs, and nothing more. Everyone agrees with it, and almost nobody fully does it. The honest version is tedious: list exactly which actions a role needs, on exactly which resources, and keep revisiting that list as the system changes.

Most teams end up somewhere between "one wildcard admin role for everything" and real least privilege. A surprising number of breaches happen in that gap.

## Why wildcard policies win by default

It's much faster to grant `s3:*` on `*` than to work out the six specific actions a service actually uses. So under deadline pressure, broad policies win.

The risk is real. If a credential leaks, or a vulnerable dependency runs with that role, the damage it can do is the size of the wildcard, not the size of what the service actually does.

```json
{
  "Effect": "Allow",
  "Action": "s3:*",
  "Resource": "*"
}
```

Compare that with a policy that matches what an image-processing service really does, reading from one bucket and writing to another:

```json
{
  "Effect": "Allow",
  "Action": ["s3:GetObject"],
  "Resource": "arn:aws:s3:::uploads-raw/*"
},
{
  "Effect": "Allow",
  "Action": ["s3:PutObject"],
  "Resource": "arn:aws:s3:::uploads-processed/*"
}
```

With the second version, a stolen credential for this service can read from one bucket and write to another. That's all. It can't delete objects, list other buckets or touch any other AWS service. It takes more work up front to write, and it's worth it.

## Use Access Analyzer instead of guessing

Writing a minimal policy from scratch by reading the docs is slow and easy to get wrong. It's easy to miss an action the service only uses in an edge case.

AWS IAM Access Analyzer can generate a policy from what a role *actually did*, based on its CloudTrail activity over a period of time:

```bash
aws accessanalyzer start-policy-generation \
  --policy-generation-details principalArn=arn:aws:iam::123456789012:role/image-processor \
  --cloud-trail-details '{"trails":[{"cloudTrailArn":"arn:aws:cloudtrail:us-east-1:123456789012:trail/main","allRegions":true}],"startTime":"2026-01-01T00:00:00Z"}'
```

This flips the usual workflow:

- **The usual way:** grant broad access now and tighten it later. "Later" rarely comes.
- **The better way:** start from what you've actually seen the role do, then add anything you know it will need soon.

The second is a much more reliable route to a truly tight policy.

## Limit resources, not just actions

Limiting *which actions* are allowed is only half of least privilege. The other half is limiting *which resources* those actions apply to. A policy that allows `s3:GetObject` on `*` still lets a stolen role read every bucket in the account.

```json
{
  "Effect": "Allow",
  "Action": "s3:GetObject",
  "Resource": "arn:aws:s3:::uploads-raw/${aws:PrincipalTag/team}/*"
}
```

Policy variables like `${aws:PrincipalTag/team}` tie the allowed resources to a tag on whoever is calling. That's especially handy when dozens of similar roles each need their own slice of a shared bucket. You don't have to hand-write a separate policy for every team.

## Treat IAM policies as code, with review

IAM changes are often made directly in the console during an urgent fix. They drift away from what's in version control and never get tightened again.

Manage policies with Terraform or CloudFormation instead, and review permission changes in pull requests. That catches over-broad grants before they ship, not during a security audit months later.

```hcl
resource "aws_iam_role_policy" "image_processor" {
  name = "s3-scoped-access"
  role = aws_iam_role.image_processor.id
  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      { Effect = "Allow", Action = ["s3:GetObject"], Resource = "arn:aws:s3:::uploads-raw/*" }
    ]
  })
}
```

Have someone specifically review IAM changes, even informally. They'll catch the "just add `*` to unblock myself" commits that would otherwise merge without anyone noticing.

## A real way this goes wrong

A developer is blocked on a Friday, so a service role gets `s3:*` on `*`. Six months later, a dependency with an SSRF vulnerability lists the buckets and copies a backup. Nobody notices. CloudTrail is on, but nobody reviews IAM changes.

A tighter design would have allowed one bucket ARN, one prefix and only the needed actions. It would also have used a **permission boundary**, a cap that stops even admin developers from widening production roles.

The mistake was treating IAM as an "unlock" button. Instead:

1. Start from the API calls the service actually makes, as shown in the logs.
2. Write the policy from those.
3. Deliberately break that path in staging to confirm the policy really restricts it.

## When least privilege isn't the first fix

- Don't spend a month perfecting IAM while the app still uses a shared root key stored in a repo. Fix that first.
- Least privilege won't stop a stolen credential that *needs* the permissions it has. Pair it with short-lived credentials and detection.
- Don't copy AWS's managed Admin policies into custom production roles.

Use least privilege wherever you can name the resource and the actions. For the exceptions, use a temporary "break-glass" role that logs every use.
