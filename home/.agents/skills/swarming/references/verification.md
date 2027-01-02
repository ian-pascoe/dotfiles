# Verification and synthesis

Once synthesis is gated on coverage, run independent frontier **synthesizer** pass(es) in parallel in clean contexts, **blind** to each other, reading full shard files on disk:

- **Primary synthesizer**: checks every claim directly against primary source files or URLs for **entailment**, **path/guard feasibility**, and numeric consistency before ranking (ignoring worker repetition counts), deduplicates by `(claim/defect, location)`, discards false positives and design-intentional behaviour, marks unreachable-source claims `unverified`, preserves minority-branch findings, and ranks verified findings. When combined shard size would crowd out primary-source verification in one context window, first reduce related shard clusters into `pass-<k>/group-<gg>.md` preserving verbatim locators, basis, and statuses, then verify high-severity, cross-group, and disputed claims directly against raw shards and primary sources.
- **Second-opinion verifier** (when a second comparable frontier family/tier is configured or for high-stakes audits): independently inspects shards and primary sources with a **falsification and blind-spot mandate** to refute weak causal chains and surface missed cross-shard seams.

Require each synthesizer to write `pass-<k>/synthesis-<role>.md` covering verified findings (with primary-source confirmation), rejected claims (with discard reasons), and `unverified` items, then return a compact pointer summary.

Done when every synthesizer's output file exists in `pass-<k>/` accounting for every shard claim across verified, rejected, and unverified dispositions, and every synthesizer has returned its pointer summary.
