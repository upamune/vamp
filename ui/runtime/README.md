These three bundles and the MIT license are unmodified files from [anomalyco/blood-web at 7455e0ebf55a8fe4691380ed100dc1eef2054687](https://github.com/anomalyco/blood-web/tree/7455e0ebf55a8fe4691380ed100dc1eef2054687/js). The boot module loads net and motion relative to its own URL as needed.

When updating blood-web, update both Git dependencies, regenerate the workspace lock with `blood pkg lock`, and copy the same three minified bundles and license from the new revision. Keep the WASM ABI and browser runtime on the same commit.
