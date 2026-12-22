# Free-to-premium value matrix (implementation priorities)

**Future premium:** $4.99 USD one-time, ReDown-style Stripe purchase/recovery. The current build is app-only and entitlement-ready, no payment provider deployed. Every free feature below remains free and available offline. Product config initially presents two slots but no hardcoded counts in schema/core. Premium adds scale/advanced capability; no arbitrary caps on normal editing or access to user's work. Select and qualify initial premium features after free base stable. Do not advertise unimplemented features.

| Free feature | Additive premium feature | Why free creates willingness to pay |
| --- | --- | --- |
| Two initial configured intake slots | Named collections, scalable intake workspace organization | Frequent capture users benefit from managing many resources |
| Individual screenshot/capture | Explicit sequential capture sessions with grouping | Repeated acquisition becomes easier to organize; no persistent covert capture |
| Single image conversion | Batch conversion | Repetitive manual work becomes a time-saving queue |
| Manual crop/resize | Batch transforms, saved crop/resize profiles | Consistent repetitive processing becomes automatic |
| Individual output formats and sizes | Multi-output export variants | One edited asset serves multiple destinations and sizes |
| Manual quality/compression | Deterministic target-byte-size optimizer | Exact upload needs justify more sophisticated optimization |
| Manual opaque redaction | Local assisted detection of candidates, confirmation required | Many documents benefit from suggestions, manual safety stays free |
| Multiple image layers, text, unlimited practical normal editing | Advanced alignment/layout templates and repeated compositions | More complex designs benefit from precision/reuse |
| Offline preset fonts and existing referenced fonts | Custom font files and ZIPs, custom library management | Users can bring their own type collections |
| Manual transforms and standard export presets | Versioned reusable recipes and custom export pipelines | Users can reproduce sequences and multi-project processing |
| PNG/JPEG/WebP standard outputs | Qualified additional codecs (AVIF/TIFF etc.) | Specialized formats serve advanced workflows |
| Local project organization, undo/redo, backup | Named snapshots, advanced search and organization, scheduled local backup if qualified | Large project collections benefit from additional organization; no charge for ordinary recovery |
| Visual image/text composition | Local OCR, segmentation/background removal | Richer extraction and manipulation reduce manual work |
| Text/image signatures or watermark overlays | Batch placement templates | Publisher consistency without imposing a Snipak watermark |
| Free single-project programmatic command and API contracts | Reusable multi-project automation orchestration | Agents and power users automate scale without restriction on basic commands |

Implementation order: P01 batch transforms/exports, reusable declarative recipes and multi-output; P02 byte-size optimization, advanced codecs, organization/templates; later qualified model-based OCR/segmentation/assisted redaction and additional workflows. Use registered capability IDs rather than hardcoded price or UI flags. All product, UI, SDK/API and job routes share authorization. No fake unlock, artificial delay, watermark, per-layer tax, forced network check or removal of free ability. Set transparent unavailable/locked/authorized states. If implementing premium feature now, unit/integration/test-profile enable it with injected resolver and actual output; production app remains free + locked qualified premium until authorized commerce. Future provider change must not require an editor rewrite.