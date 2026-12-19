# CodeHealer CLI

The `ch` command fixes a Jira ticket in a repo that is already cloned on the laptop.

Full setup, including model keys and the fix flow, is in the [root README](../README.md).

```bash
cd cli
npm install
npm link
ch init
ch model test
cd /path/to/your-project
ch open --test "npx tsc --noEmit"
ch tickets
ch fix KAN-33
ch diff
ch pr
```

If you are already inside the target repo, `ch open --test "..."` uses the current folder. The original checkout is not edited. The fix runs in a separate worktree, and `ch pr` pushes only after you type `yes`.
