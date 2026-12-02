---
title: "Spring AI Advisors: Practical RAG Without a Framework Religion"
slug: "spring-ai-advisors-rag"
description: "Advisors around ChatClient, QuestionAnswerAdvisor, and the retrieval details that matter: chunking, filters, and not stuffing the window."
publishedAt: "2026-09-09"
category: "Spring Boot"
tags:
  - Spring Boot
  - Spring AI
  - RAG
  - Java
sources:
  - title: "Spring AI Advisors"
    publisher: "Spring"
    url: "https://docs.spring.io/spring-ai/reference/api/advisors.html"
  - title: "Retrieval Augmented Generation"
    publisher: "Spring AI docs"
    url: "https://docs.spring.io/spring-ai/reference/api/retrieval-augmented-generation.html"
---

Spring AI's `ChatClient` is a fluent wrapper over different model providers. **Advisors** are interceptors that run around each call, handling things like logging, conversation memory, safety checks and **RAG** (retrieval-augmented generation: looking up relevant documents and adding them to the prompt).

`QuestionAnswerAdvisor`, and other vector-store retrieval advisors, fetch documents and inject them into the prompt. That's convenient. It's also how teams ship a demo that retrieves the wrong chunk of a PDF, and answers confidently anyway.

## Advisors are a chain, not magic memory

Order matters:

- A **retrieval** advisor should run before the model call, once you have the user's question (and any rewritten version of it).
- A **logging** advisor should redact sensitive data.
- **Token-counting** advisors belong in production if you pay per token.

Write a small custom advisor when you need to filter the vector store by tenant. Generic RAG that searches the entire corpus is a data leak.

```java
ChatClient.builder(model)
  .defaultAdvisors(
      new QuestionAnswerAdvisor(vectorStore,
          SearchRequest.builder().topK(4).build()))
  .build();
```

`topK=4` is a guess:

- **Too small,** and it misses the table that answers the question.
- **Too large,** and the context window fills with near-duplicates. Latency and cost jump, and the model latches on to the wrong paragraph.

Measure how well answers stick to the sources using a fixed "golden" set of questions, not by whether it "feels better".

## Chunking and metadata beat clever prompts

Split documents along their structure, like headings and pages, with some overlap between chunks.

Store metadata such as `tenant_id`, `doc_id` and `as_of_date`, and **filter** on it before the similarity search. Similarity search without a filter is how employee A ends up seeing employee B's handbook.

Re-rank results if you can afford a second model. Hybrid search with BM25 keyword matching often beats plain embeddings on identifiers and error codes.

Don't run retrieval on every casual chat message; only retrieve when the intent needs it. Be careful caching query embeddings, for privacy reasons. When retrieval scores are low, the advisor should fall back to "I don't know". Refusing outright instead is a product decision you have to implement; it isn't a default.

## The operational side

Vector stores like Pgvector, OpenSearch and Pinecone are another production database. They need backups and a schema, and they can be poisoned with bad data. Ingestion pipelines deserve the same review as any other ETL. For model outages, set timeouts and fallbacks on `ChatClient`.

**Prompt injection** is real: retrieved documents are **untrusted text**, and they can contain instructions aimed at the model. Treat them like untrusted HTML.

Spring AI keeps renaming types as the project evolves, so pin your versions. Keep your chunker and filters in code you own, even if the advisor classes change.

Read the advisors reference, then build a 20-question evaluation set from real support tickets. If the top retrieved result is wrong, no advisor chain will save the answer. RAG is search plus a model, so debug the search first.
