# Public releases

The project owner has granted standing authorization in `AGENTS.md` to publish each completed and reviewed batch to the existing public Site `hellowords-explore`. Publish the artifact that passed GitHub-hosted acceptance once per batch. Record the version and live verification in the current delivery cursor.

For milestone releases with at least 10,000 globally unique, visibly grounded spatial display terms, use `npm run release:check -- --milestone`. For a preview covered by the owner's authorization, use `HELLOWORDS_EXPLICIT_PREVIEW_APPROVAL=YES npm run release:check -- --explicit-user-preview`. Both routes require full GitHub-hosted verification against the same clean commit before deployment.

Both preflights require current anchor reviews. A historical human review retains its provenance. An `image-reviewed` scene qualifies with a visual-model receipt for its exact scene JSON, photo and complete anchor and portal counts. The receipt identifies the retained evidence in `scripts/data/model-anchor-reviews.json`.

One authorized batch produces one public version. A failed check, a partial batch, a single-scene completion, or an agent completion must not create a Sites version. Local development and local previews remain allowed.
