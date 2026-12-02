---
title: "Helm Charts: Values, Templates, and the Gotchas That Bite in Production"
slug: "helm-charts-values-templates-and-gotchas"
description: "A practical look at how Helm's values and templating actually resolve, plus the recurring mistakes that turn a simple chart into a debugging session."
publishedAt: "2025-09-29"
updatedAt: "2026-09-16"
category: "DevOps"
tags:
  - Kubernetes
  - Helm
  - DevOps
  - Infrastructure
---

Helm is sold as "a package manager for Kubernetes", which undersells how much of it is really a **templating engine** with strong opinions about merging YAML. Most of the pain teams hit isn't with installing or upgrading. It's with how values get combined, and with Go template syntax producing something slightly different from what you meant. Here's what actually trips people up.

## Values merge; they don't replace whole blocks

The most common surprise: overrides in a values file are **merged** into the chart's defaults, map by map, rather than replacing whole blocks.

Say the chart's defaults define a `resources` block with both `requests` and `limits`, and your override only sets `limits.memory`. The default `requests` survive, because maps merge recursively. **Lists don't merge, though.** They're replaced entirely.

```yaml
# chart defaults (values.yaml)
resources:
  requests:
    cpu: 100m
    memory: 128Mi
  limits:
    cpu: 500m
    memory: 256Mi

# your override (prod-values.yaml)
resources:
  limits:
    memory: 512Mi
```

Result: `requests` is unchanged, `limits.cpu` is unchanged, and only `limits.memory` changes. Now compare a list field like `env`:

```yaml
# override replaces the ENTIRE env list, not just one entry
env:
  - name: LOG_LEVEL
    value: debug
```

If the chart's default list had five environment variables, this override leaves you with exactly one. That's a frequent cause of "why did my other env vars disappear?" incidents after a values change.

## Templates run before Kubernetes sees any YAML

Helm renders templates into plain YAML on your machine before anything reaches the API server. So whitespace and indentation mistakes in templates produce YAML errors that have nothing to do with Kubernetes itself.

The `nindent` and `indent` functions exist because Go templates don't understand YAML structure at all; they just substitute text.

```yaml
{{- if .Values.podAnnotations }}
metadata:
  annotations:
    {{- toYaml .Values.podAnnotations | nindent 4 }}
{{- end }}
```

Forget the `-` in `{{-` and you get stray blank lines. In the wrong place, those can shift indentation just enough to make invalid YAML, or attach a block to the wrong parent key.

Run `helm template . --debug` before every meaningful change. It's the fastest way to see exactly what will be applied, without touching a cluster.

## Subcharts can't see your top-level values

When a chart depends on **subcharts**, the parent's top-level values aren't automatically visible to them. You have to nest them under the subchart's name:

```yaml
# parent values.yaml
postgresql:
  auth:
    database: myapp
  primary:
    persistence:
      size: 20Gi
```

The one exception is `global:`. Anything under a top-level `global` key is passed down to every subchart. That makes it the right place for things like image pull secrets or a shared environment label, and the wrong place for chart-specific settings, since every subchart receives them whether it uses them or not.

## Test before you ship

`helm lint` catches structural problems. It won't catch a mistyped values path that quietly turns into `nil` instead of failing. Use `required` for values that must be set:

```yaml
image:
  repository: {{ required "image.repository is required" .Values.image.repository }}
```

Then add `helm template --values prod-values.yaml | kubectl apply --dry-run=server -f -` to CI. Together these catch most classic Helm surprises before they reach a real cluster, instead of during an incident.

## A worked example

- The chart ships defaults in `values.yaml`, and the environment repo holds `values.prod.yaml`.
- Templates use `required` for values that must be set.
- CI runs `helm template` and diffs the output against a known-good render.
- The chart version is pinned.
- `lookup`, which queries the live cluster, is avoided so CI can render without access.

A classic gotcha is `toYaml | nindent` whitespace breaking ConfigMaps.

## Common mistakes

- Templates full of logic, turning YAML into a programming language.
- `latest` image tags.
- Subcharts with clashing CRDs, or CRDs installed in hooks that never get upgraded.
- `helm upgrade --force` out of habit.
- Whole files pasted in as values.
- Values coming from two places, neither documented.
- An unquoted `{{ .Values.host }}`: a value starting with `*` breaks the YAML.
- `helm upgrade` without `--reuse-values`, quietly dropping a production replica count back to the chart's default of 1.
- Floating subchart versions, so an upgrade deletes a CRD.

The fixes: quote values, validate them against a schema, pin versions, and diff the rendered manifests in CI.

## When Helm is the wrong tool

Three static YAML files don't need Helm; Kustomize may be enough. Don't generate 500 slightly different charts by copy-paste; use a library chart or an operator. If you need real programming, an operator or cdk8s may be clearer. Don't use Helm in place of Terraform for cloud resources. And if your chart is a fork you can't upgrade, the tool has already failed you. Use Helm when values and templates are tested artefacts, not a pastebin.
