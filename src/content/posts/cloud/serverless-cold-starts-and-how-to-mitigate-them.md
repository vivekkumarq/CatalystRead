---
title: "Serverless Cold Starts and How to Actually Mitigate Them"
slug: "serverless-cold-starts-and-how-to-mitigate-them"
description: "What causes cold starts in serverless functions, why runtime and package size matter more than most tuning knobs, and the mitigations that actually move the needle."
publishedAt: "2025-09-08"
updatedAt: "2026-09-16"
category: "Cloud"
tags:
  - Serverless
  - Cloud
  - AWS
  - Performance
---

A **cold start** happens when a serverless platform has to set up a fresh environment before your function can handle a request. Cold starts get blamed for many serverless performance complaints.

The fix most people try first, giving the function more memory, often just covers up a deeper problem with the runtime you chose or the size of your package. Once you understand what actually happens during a cold start, it's obvious which fixes are worth the effort, and which only nudge the number without dealing with the cause.

## What's actually slow

A cold start has several steps:

1. Creating a new execution environment.
2. Downloading and starting the language runtime.
3. Loading your deployment package.
4. Running any code at the top level of your module, before the handler even runs.

For a large Node.js function with a heavy tree of dependencies, step 4 (initialization), not creating the sandbox, is often the biggest part:

```javascript
// This runs on every cold start, before the handler is invoked
const AWS = require('aws-sdk');          // large, slow to parse
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();       // connection setup at module scope

exports.handler = async (event) => {
  // ...
};
```

Every import at the top of the file is parsed and run before the first request can be served. A function with a 40 MB package and a dozen heavy imports can spend hundreds of milliseconds just loading code, and none of that is AWS's fault.

## Your runtime choice matters more than most tuning

- **Node.js and Python** generally cold-start faster than JVM languages.
- **Java** adds real overhead from loading classes and warming up the JIT compiler.
- **Go and Rust** compile to a native binary with almost no runtime to start up, so they usually cold-start fastest of all.

```dockerfile
# A minimal Go Lambda has almost nothing to initialize at cold start
FROM public.ecr.aws/lambda/provided:al2023 AS base
COPY bootstrap /var/runtime/bootstrap
CMD ["handler"]
```

If a workload really is sensitive to cold-start latency, for example a user-facing API that's called only now and then rather than a steady background job, choosing the runtime alone can win more than any amount of tuning inside a slower one.

## Shrink the package and load dependencies lazily

A smaller deployment package means less code to load before the handler runs. Bundling with esbuild or webpack, tree-shaking out unused code and leaving dev dependencies out of the deployed artifact all measurably cut init time:

```bash
esbuild src/handler.js --bundle --minify --platform=node --outfile=dist/handler.js
```

If a dependency is only needed on a rarely-used code path, import it *inside* the handler instead of at the top of the module. Then only the requests that need it pay the cost:

```javascript
exports.handler = async (event) => {
  if (event.requiresPdfExport) {
    const { generatePdf } = require('./pdf-generator'); // loaded on demand
    return generatePdf(event);
  }
  return { statusCode: 200, body: 'ok' };
};
```

## Provisioned concurrency, and when it's worth paying for

For endpoints where even an occasional cold start isn't acceptable, **provisioned concurrency** keeps a set number of environments already started and ready:

```bash
aws lambda put-provisioned-concurrency-config \
  --function-name checkout-api \
  --qualifier prod \
  --provisioned-concurrent-executions 5
```

It isn't free. You pay for those environments whether or not they're handling traffic. So save it for functions with a known, steady baseline of traffic, where the cost is predictable. Don't use it for spiky or rarely-called functions, where you'd mostly be paying for idle capacity. For those, a smaller package and a faster runtime usually get you most of the benefit, with no ongoing cost.

## A practical approach

- For Java, use Lambda SnapStart. Otherwise, consider a smaller Node.js function.
- Use provisioned concurrency for the latency-critical path, such as login during business hours.
- In your traces, measure init time separately from invoke time.
- Keep the package small.
- Don't put the function in a VPC unless it needs to be, because attaching a network interface can add delay.
- A scheduled "warm-up" ping is a last resort, and it still costs money.
- Compare p99 latency with and without provisioned concurrency in a load test, not by clicking around in the console.

## Common mistakes

- Gigabyte-sized images.
- Init code that downloads machine learning models.
- Global state that assumes only one request ever runs.
- Timeouts shorter than the cold start itself.
- Provisioned concurrency on every function.
- Putting functions in a VPC with a NAT gateway for no reason.
- Forgetting that containers that "scale from zero" have cold starts too. They aren't Lambda, but the same physics applies.
- Blaming the language when the real problem is an 80 MB framework.

## When these fixes won't help

- A steady 500 requests per second may be cheaper and simpler on an always-on service.
- Cold-start tuning won't fix a business query that takes 2 seconds.
- Don't use provisioned concurrency as a substitute for shrinking your artifact.
- Long-lived WebSocket connections may not fit the serverless model.
- If you can't accept *any* cold start, don't choose a platform that scales to zero.
- Loading models onto GPUs needs a different way of serving altogether.
