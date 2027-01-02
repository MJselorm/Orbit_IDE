# ADR 0005: Adopt an Open-Core Product Direction

- **Status:** Direction confirmed; licenses, legal review, and commercial boundaries pending.
- **Date:** 2026-12-06

## Context

The product direction is open-core. It uses Code - OSS and plans product-owned IDE customizations and AI agent infrastructure, while potential commercial and team/enterprise capabilities may be considered. Open-source licensing, trademark rights, dependency terms, marketplace conditions, and redistribution are not interchangeable.

## Decision

Keep the following ownership/distribution categories explicitly distinct in architecture and future packaging:

1. **Upstream IDE foundation:** Code - OSS and its bundled components, obtained at a reviewed pinned revision under their applicable licenses and notices.
2. **Product-owned open-source candidates:** IDE customizations, shared contracts, agent infrastructure, and other components only after their own licenses and contribution terms are selected.
3. **Potential commercial capabilities:** not yet defined, approved, or licensed; isolate through documented contracts if later authorized.
4. **Potential team/enterprise capabilities:** may include organization-specific needs, but no feature split or distribution entitlement is assumed.

Do not make proprietary services a hidden requirement of open-source components. Maintain component provenance, license inventory, notices, and package composition. Review Microsoft trademarks and proprietary assets separately from Code - OSS MIT obligations. Evaluate Visual Studio Marketplace eligibility/terms and Open VSX independently. No upstream source acquisition or product distribution should occur before qualified legal review.

## Consequences

- This ADR records product direction, not legal approval or a license grant.
- The repository's own license remains pending; each product-owned component and artifact needs a documented license decision.
- Commercial and team/enterprise boundaries, revenue features, source availability, and extension distribution are unresolved.
- Code - OSS MIT notices and all applicable third-party notices must be preserved where required; trademark and proprietary asset restrictions remain separately applicable.

## Alternatives considered

- **License the entire product uniformly before defining component boundaries:** deferred because upstream, product-owned, and potential commercial components have different ownership and terms.
- **Assume Code - OSS license covers the product or its assets:** rejected.
- **Select Marketplace or Open VSX by default:** rejected pending terms, eligibility, extension-license, and distribution review.

## Required follow-up

Obtain qualified legal review of Code - OSS and bundled third-party licenses, trademarks/assets, extension marketplace terms, licenses for our components, commercial/team distribution boundaries, and packaging obligations. Record conclusions and conditions before M1 acquisition or M15 distribution.

For the E1 Windows 11 x64 local-development scope and acquisition gate, see [ADR 0006](./0006-e1-licensing-and-distribution-gates.md).
