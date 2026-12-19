# Process

How the project gets built.

- The coding is done by subagent workers running on deepseek-v4.1-flash. If that model gets rate limited, muse-ember-1.1 takes over. Every milestone is checked by an independent reviewer agent before I accept it.
- Only one agent writes to the repo at a time, so parallel work never conflicts. Research and reviews run alongside the writer.
- A milestone only counts as done when all gates pass locally: cargo fmt, clippy with warnings as errors, cargo test, svelte-check, eslint and prettier.
- Nothing is ever committed without artu saying so explicitly.
- The orchestration scripts that drive the agents live in .pi/workflows/ and are gitignored.
