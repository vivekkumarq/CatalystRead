---
title: "AWS Organizations SCPs: The Guardrail That Beats a Strongly Worded Wiki"
slug: "multi-account-aws-organizations-scp"
description: "Service control policies in a multi-account org: deny lists, allowed regions, and why SCPs do not replace IAM identity policies."
publishedAt: "2026-09-17"
category: "Cloud"
tags:
  - Cloud
  - AWS
  - IAM
  - Organizations
sources:
  - title: "Service control policies (SCPs)"
    publisher: "AWS Organizations"
    url: "https://docs.aws.amazon.com/organizations/latest/userguide/orgs_manage_policies_scps.html"
  - title: "AWS Organizations"
    publisher: "Amazon Web Services"
    url: "https://docs.aws.amazon.com/organizations/latest/userguide/orgs_introduction.html"
---

Many AWS accounts without **AWS Organizations** are just a pile of separate root users. With Organizations, you get:

- a tree of **organizational units (OUs)** to group accounts,
- one combined bill,
- **service control policies (SCPs)**.

An SCP is a JSON policy that sets the **maximum permissions** for every account in an OU. It can't *grant* anything that IAM didn't already grant. But it can take things away. For example, it can:

- deny `ec2:Create*` in a sandbox OU,
- deny the use of regions you don't operate in,
- deny turning off CloudTrail.

That's the whole point of a "landing zone": guard rails that no account inside can remove.

## Deny is the usual shape

You could write an allow-list SCP, where `"Effect":"Allow"` is the only statement. But these are easy to get wrong, and can break AWS's own services if you forget a required service principal.

Prefer **deny** statements with conditions instead:

- deny when `aws:RequestedRegion` isn't `eu-west-1` or `us-east-1`,
- deny changes that would weaken S3 public access blocks,
- deny leaving GuardDuty.

AWS attaches a `FullAWSAccess` policy by default. If you remove it without a replacement, you lock everyone out.

```json
{
  "Effect": "Deny",
  "Action": ["*"],
  "Resource": "*",
  "Condition": {
    "StringNotEquals": {
      "aws:RequestedRegion": ["us-east-1", "eu-west-1"]
    }
  }
}
```

**Exceptions need a proper path.** Use a break-glass role in a security account, not a hole punched in every workload account.

**Test SCPs in a sandbox OU first.** An SCP that denies `iam:*` with no exceptions can stop you from doing the incident response written in your own runbook.

## SCPs, identity policies and resource policies

What someone can actually do is the **overlap** of all of these:

- their identity policy,
- any permission boundary,
- the SCP,
- any session policy,
- the resource policy.

An S3 bucket policy can still allow a confused-deputy attack if you only thought about SCPs.

Also know the exceptions:

- SCPs don't apply to the management account the way people assume.
- They don't restrict AWS service-linked roles in the same way. Read the current docs.

**Account vending** (Control Tower, AFT or something homemade) should attach SCPs when each OU is created.

Drift happens when someone attaches `AdministratorAccess` and believes the region SCP still protects them. It does, unless the action is in one of the exempt prefixes.

## How to organize the tree

- Group OUs by **environment and security level** (prod, sandbox, security, suspended), not by every team's name.
- Teams get accounts. OUs get policies.
- Moving an account to a different OU changes its maximum permissions. Treat it as a proper, reviewed change.

## Getting started

Read the SCP evaluation chapter until you can explain why a user with `AdministratorAccess` still can't create a resource in `ap-south-1`. Then write the deny-region policy, and a sandbox that proves it works. A wiki page doesn't get evaluated when someone calls `CreateBucket`.
