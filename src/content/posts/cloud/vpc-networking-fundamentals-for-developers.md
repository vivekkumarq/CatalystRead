---
title: "VPC Networking Fundamentals Every Developer Should Actually Know"
slug: "vpc-networking-fundamentals-for-developers"
description: "A practical walkthrough of VPC networking concepts, from subnets and route tables to security groups, aimed at developers who deploy but don't design networks."
publishedAt: "2026-01-05"
updatedAt: "2026-09-16"
category: "Cloud"
tags:
  - Cloud
  - Networking
  - AWS
  - Infrastructure
---

Most application developers treat the VPC (virtual private cloud) as something someone else set up. That lasts right up until a service can't reach a database, and debugging turns into a rushed crash course in route tables and security groups.

You only need a working picture of a handful of ideas: **subnets**, **route tables** and **security boundaries**. With those, that debugging session goes from guesswork to a five-minute checklist.

## "Public" and "private" subnets are a routing decision, not a label

A subnet is "public" or "private" purely because of where its route table sends internet traffic (`0.0.0.0/0`). There's nothing else special about it.

- A **public** subnet sends internet traffic to an **internet gateway**.
- A **private** subnet sends it to a **NAT gateway**, or nowhere at all.

```
Public subnet route table:
0.0.0.0/0  -> igw-0abc123          (internet gateway, direct)
10.0.0.0/16 -> local

Private subnet route table:
0.0.0.0/0  -> nat-0def456          (NAT gateway, outbound only)
10.0.0.0/16 -> local
```

What this means in practice: a resource in a private subnet can start connections *out* through the NAT gateway, to download a package or call an external API. But nothing on the internet can start a connection *in* to it.

That one-way door is exactly why databases and internal services belong in private subnets. They need outbound access for updates and for calling other services, but should never be reachable directly from outside the VPC.

## Security groups remember, NACLs don't

This difference causes more confusion than almost anything else in VPC networking.

- **A security group is stateful.** It remembers connections. If you allow inbound traffic on port 443, the replies are automatically allowed back out, whatever the outbound rules say.
- **A network ACL (NACL) is stateless.** It judges every packet on its own. You must allow both the incoming request *and* the outgoing reply, including the right range of temporary ("ephemeral") ports the reply uses.

```
# Security group: this single rule is enough for both directions
Inbound:  ALLOW  tcp/443  from 0.0.0.0/0

# NACL: you need both directions explicitly, including the ephemeral range
Inbound:  ALLOW  tcp/443       from 0.0.0.0/0
Outbound: ALLOW  tcp/1024-65535 to 0.0.0.0/0   # ephemeral response ports
```

Most teams should use security groups for everyday access control. Keep NACLs for broad, subnet-wide deny rules, like blocking a known bad IP range, where their simple, explicit nature actually helps instead of causing confusing mistakes.

## "It can't reach the database" is usually one of three things

When a service in one subnet can't reach something in another, the cause is almost always one of these:

1. **The destination's security group** doesn't allow inbound traffic from the source's security group or IP range.
2. **The source subnet's route table** has no path to the destination. This is common when the destination is in a peered VPC and the route wasn't added on both sides.
3. **The destination's own operating system firewall** is blocking the connection, regardless of any AWS setting.

```bash
# Quick diagnostic: does the destination security group allow the source?
aws ec2 describe-security-groups --group-ids sg-0123456789 \
  --query 'SecurityGroups[0].IpPermissions'
```

Check security groups first. It's usually the fastest route to an answer. From the client's side, both a routing problem and a security group problem tend to look the same: a connection that just hangs and times out.

## Peering and transit gateways don't add routes for you

Creating a VPC peering connection, or attaching a VPC to a transit gateway, doesn't automatically make traffic flow. **Each side's** route table still needs an explicit route that sends traffic for the other VPC's address range to the peering connection or transit gateway attachment.

This is the single most common cause of "I set up peering but it still doesn't connect." The fix is to check the route tables on *both* sides, not just confirm the peering connection shows as `active`.

## A real way this goes wrong

An app times out connecting to a managed database. The security groups allow port 5432, so the team blames the database. The real cause turns out to be one of these:

- the subnet has no route to the database endpoint,
- the database is in a different VPC with no peering,
- the NACLs allow outbound traffic but not the ephemeral-port replies.

Meanwhile, someone attached a public IP "just to test", and the instance was scanned by attackers within minutes.

The mistake was debugging the application process instead of the network path. Check the route, the security groups, the NACLs and DNS. Draw how the packets travel. And for reaching AWS APIs, prefer VPC endpoints over sending everything through a NAT gateway to the internet.

## When you don't need this

- A tutorial app on a PaaS doesn't need a custom VPC.
- Don't build a web of peering connections if a shared-services setup or PrivateLink would do.
- Developers shouldn't be the only people who can change production routes.

Learn enough to debug. Let a platform team own the risky defaults. Use this knowledge when you actually own the network path.
