# Contributing to md-to-slack

Bug reports, ideas and pull requests are welcome. This guide covers how to set up the project, run the checks and get a change released.

## Setup

The project uses Node.js and [pnpm](https://pnpm.io). These are versioned in `.tool-versions` for easy setup via [asdf](https://asdf-vm.com).

```shell
git clone https://github.com/nicoespeon/md-to-slack
cd md-to-slack
pnpm install
```

> This repository includes a list of suggested VS Code extensions.
> It's a good idea to use [VS Code](https://code.visualstudio.com) and accept its suggestion to install them, as they'll help with development.

## Pre-requisites

To run the project, you'll need:

- [Node.js](https://nodejs.org)
- [pnpm](https://pnpm.io)

The exact versions are listed in `.tool-versions`. To use them automatically, you can use [asdf](https://asdf-vm.com) and run `asdf install`.

## Building

Run [**tsup**](https://tsup.egoist.dev) locally to build source files from `src/` into output files in `dist/`:

```shell
pnpm build
```

Add `--watch` to run the builder in a watch mode that continuously cleans and recreates `dist/` as you save files:

```shell
pnpm build --watch
```

## Formatting

[Prettier](https://prettier.io) is used to format code.
It should be applied automatically when you save files in VS Code or make a Git commit.

To manually reformat all files, you can run:

```shell
pnpm format --write
```

## Linting

[ESLint](https://eslint.org) is used with [typescript-eslint](https://typescript-eslint.io) to lint JavaScript and TypeScript source files.
You can run it locally on the command-line:

```shell
pnpm run lint
```

ESLint can be run with `--fix` to auto-fix some lint rule complaints:

```shell
pnpm run lint --fix
```

Note that you'll need to run `pnpm build` before `pnpm lint` so that lint rules which check the file system can pick up on any built files.

## Type Checking

You should be able to see suggestions from [TypeScript](https://typescriptlang.org) in your editor for all open files.

However, it can be useful to run the TypeScript command-line (`tsc`) to type check all files in `src/`:

```shell
pnpm tsc
```

Add `--watch` to keep the type checker running in a watch mode that updates the display as you save files:

```shell
pnpm tsc --watch
```

## Testing

[Vitest](https://vitest.dev) is used for tests.
You can run it locally on the command-line:

```shell
pnpm test
```

It will run in watch mode by default and re-run tests when it detects changes to the file system.

### Against a real Slack

Types and unit tests can't tell whether Slack accepts a message. To check for real, a script posts a series of cases to a Slack channel and reports which ones Slack accepted or rejected:

```shell
pnpm smoke:slack
```

It needs a `.env` file with the token of a Slack app that has the `chat:write` scope, and the channel (or member ID) to post to:

```shell
SLACK_BOT_TOKEN=xoxb-…
SLACK_CHANNEL=…
```

Add `--dry-run` to list the cases without posting, or `--only=table` to run the cases whose name contains "table". Run it before a release that changes what is sent to Slack, then have a look at the channel: the script can't tell whether the result looks right.

## Deployment

The project uses [release-please](https://github.com/googleapis/release-please) to automatically create new releases and update the CHANGELOG.

To make this work, we need to follow the [Conventional Commits](https://www.conventionalcommits.org/en/v1.0.0/) specification.

The most important prefixes you should have in mind are:

- `fix:` which represents bug fixes, and correlates to a SemVer patch.
- `feat:` which represents a new feature, and correlates to a SemVer minor.
- `feat!:`, or `fix!:`, `refactor!:`, etc., which represent a breaking change (indicated by the !) and will result in a SemVer major.

It's fine if you don't follow the convention yourself for the commits. If you open a pull request, only its title matters. That's what will be used to create the merge commit for release-please to pick up.
