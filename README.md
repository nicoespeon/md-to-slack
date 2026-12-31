# Markdown to Slack

> Converts Markdown to Slack-compatible text.

<br>
<div align="center">
  <img src="https://github.com/nicoespeon/md-to-slack/blob/main/assets/md2slack-logo.png?raw=true" width="300px" />
</div>
<br>

[![NPM package](https://img.shields.io/npm/v/md-to-slack.svg?style=for-the-badge)](https://www.npmjs.com/package/md-to-slack)
[![CI status](<https://img.shields.io/github/actions/workflow/status/nicoespeon/md-to-slack/ci.yml?style=for-the-badge&label=CI%20(main)>)](https://github.com/nicoespeon/md-to-slack/actions/workflows/ci.yml)
[![License](https://img.shields.io/npm/l/md-to-slack.svg?style=for-the-badge)](https://github.com/nicoespeon/md-to-slack/blob/main/LICENSE.md)
[![All Contributors](https://img.shields.io/github/all-contributors/nicoespeon/md-to-slack?color=ee8449&style=for-the-badge)](#contributors)

## Features

- 💫 Converts input into Slack-compatible [mrkdwn](https://api.slack.com/reference/surfaces/formatting) syntax
- 🧱 Supports [Markdown](https://daringfireball.net/projects/markdown/) and [GitHub Flavored Markdown](https://github.github.com/gfm/) syntaxes
- 🧩 Can generate [Block Kit](https://api.slack.com/block-kit) blocks instead, to render what mrkdwn can't: tables, images and headers

## ✨ Usage

```shell
npm i md-to-slack
```

You can then use `markdownToSlack()` to convert Markdown to Slack-compatible text:

```js
import { markdownToSlack } from "md-to-slack";

const slackText = markdownToSlack("Hello **world**!");
```

So text like:

```md
Hello **World**! How are you _today_?
```

Gets transformed into the proper syntax for rendering it on Slack:

```
Hello *World*! How are you _today_?
```

### ☑️ Supported syntax

All of the [basic Markdown syntax](https://www.markdownguide.org/basic-syntax/) is supported and translated into Slack-compatible [mrkdwn](https://api.slack.com/reference/surfaces/formatting) syntax.

A few remarks though:

- Headings (`#`, `##`, etc.) are not supported by mrkdwn, so they are rendered in bold
- Images can't be displayed by mrkdwn either, so they are converted into a link to the image, labelled with its alt text
- GitHub Flavored Markdown checkboxes are converted into an equivalent emoji (☐ or ☒)
- Tables are not supported by mrkdwn either, so they are rendered as aligned text in a code block
  - A code fence (` ``` `) written in a cell would close that code block, so an invisible character is inserted between its backticks

### 🧩 Block Kit output

mrkdwn can't render everything. When you need real tables, images and headers, use `markdownToSlackBlocks()` instead. It returns an array of [Block Kit](https://api.slack.com/block-kit) blocks:

```js
import { markdownToSlackBlocks } from "md-to-slack";

const blocks = markdownToSlackBlocks(markdown);

await client.chat.postMessage({ channel, blocks, text: "Weekly report" });
```

So text like:

```md
# Weekly report

Sales are **up** this week.

![Sales chart](https://example.com/chart.png)
```

Gets transformed into:

```json
[
  {
    "type": "header",
    "text": { "type": "plain_text", "text": "Weekly report" }
  },
  {
    "type": "section",
    "text": { "type": "mrkdwn", "text": "Sales are *up* this week." }
  },
  {
    "type": "image",
    "image_url": "https://example.com/chart.png",
    "alt_text": "Sales chart"
  }
]
```

Here is what becomes a block of its own:

| Markdown                                                | Block     |
| ------------------------------------------------------- | --------- |
| `#` and `##` headings                                   | `header`  |
| Horizontal rule                                         | `divider` |
| Image alone in its paragraph, with an `http(s)` URL     | `image`   |
| Table                                                   | `table`   |
| Everything else (paragraphs, lists, quotes, code, etc.) | `section` |

The rest is rendered as mrkdwn, exactly like `markdownToSlack()` does, and consecutive text is merged into a single `section`.

A few remarks:

- Only top-level elements become blocks. A table or an image nested in a list or a quote is rendered as mrkdwn.
- `###` headings and deeper are rendered in bold, so your message keeps two levels of titles.
- Table cells are plain text for now: formatting is dropped and links are written `text (url)`. See [#91](https://github.com/nicoespeon/md-to-slack/issues/91).
- An image becomes a block only when its URL ends in `.png`, `.jpg`, `.jpeg` or `.gif`, the formats Slack displays. Any other image is rendered as a link.

#### Slack limits

Slack rejects blocks that are too big. `markdownToSlackBlocks()` handles these limits for you:

- A `section` is limited to 3,000 characters. Longer text is split into several sections.
- A `header` is limited to 150 characters. A longer heading is rendered in bold instead.
- A `table` is limited to 100 rows and 20 columns, and all the tables of a message to 10,000 characters. A table that doesn't fit is rendered as aligned text in a code block instead.

Two limits are left to you:

- A message can't have more than 50 blocks. If your Markdown can get that long, split the returned array into several messages.
- Slack downloads the images when you post the message. If one can't be reached, like a dead or private link, Slack rejects the whole message.

#### TypeScript

`md-to-slack` has no dependency on Slack packages, so you can't get a version mismatch with the SDK you use. Blocks are typed with our own `SlackBlock` type, which is checked against Slack's official types in CI. You can pass them as-is to [bolt](https://github.com/slackapi/bolt-js) or [@slack/web-api](https://www.npmjs.com/package/@slack/web-api).

```ts
import { markdownToSlackBlocks, type SlackBlock } from "md-to-slack";

const blocks: SlackBlock[] = markdownToSlackBlocks(markdown);
```

### 🔭 Next features

1. Support more of the Markdown extended syntax
2. Render formatting and links in the cells of a `table` block ([#91](https://github.com/nicoespeon/md-to-slack/issues/91))

We want to support the [extended syntax](https://www.markdownguide.org/extended-syntax/), in particular GitHub Flavored Markdown niceties.

`mrkdwn` syntax has limited capabilities, so we intend to do a "best possible conversion" like we do for checkboxes and tables.

### 🦺 Security consideration

`md-to-slack` doesn't sanitize your text, it only converts the syntax.

If your Markdown input was generated from an external source, consider sanitizing it before sending it to Slack to avoid [cross-site scripting XSS](https://en.wikipedia.org/wiki/Cross-site_scripting) attacks.

## 🤹 Alternatives

As of February 2025, the most popular solution to do a similar job is [mack](https://github.com/tryfabric/mack/tree/master). But it has pitfalls:

1. It only converts the output to Slack Block Kit objects, it doesn't handle simple mrkdwn
2. Types are out-of-date with the latest Slack API, so you can't use it in TypeScript with SDK like [bolt](https://github.com/slackapi/bolt-js)
3. CI is not passing and the code has not been changed since 2022

`md-to-slack` was built to provide a simple, up-to-date alternative that converts a Markdown input into a Slack-compatible one (mrkdwn).

## 🧑‍💻 Development

The project uses Node.js and [pnpm](https://pnpm.io). These are versioned in `.tool-versions` for easy setup via [asdf](https://asdf-vm.com).

```shell
git clone https://github.com/nicoespeon/md-to-slack
cd md-to-slack
pnpm install
```

> This repository includes a list of suggested VS Code extensions.
> It's a good idea to use [VS Code](https://code.visualstudio.com) and accept its suggestion to install them, as they'll help with development.

### Pre-requisites

To run the project, you'll need:

- [Node.js](https://nodejs.org)
- [pnpm](https://pnpm.io)

The exact versions are listed in `.tool-versions`. To use them automatically, you can use [asdf](https://asdf-vm.com) and run `asdf install`.

### Building

Run [**tsup**](https://tsup.egoist.dev) locally to build source files from `src/` into output files in `dist/`:

```shell
pnpm build
```

Add `--watch` to run the builder in a watch mode that continuously cleans and recreates `dist/` as you save files:

```shell
pnpm build --watch
```

### Formatting

[Prettier](https://prettier.io) is used to format code.
It should be applied automatically when you save files in VS Code or make a Git commit.

To manually reformat all files, you can run:

```shell
pnpm format --write
```

### Linting

[ESLint](https://eslint.org) is used with with [typescript-eslint](https://typescript-eslint.io)) to lint JavaScript and TypeScript source files.
You can run it locally on the command-line:

```shell
pnpm run lint
```

ESLint can be run with `--fix` to auto-fix some lint rule complaints:

```shell
pnpm run lint --fix
```

Note that you'll need to run `pnpm build` before `pnpm lint` so that lint rules which check the file system can pick up on any built files.

### Type Checking

You should be able to see suggestions from [TypeScript](https://typescriptlang.org) in your editor for all open files.

However, it can be useful to run the TypeScript command-line (`tsc`) to type check all files in `src/`:

```shell
pnpm tsc
```

Add `--watch` to keep the type checker running in a watch mode that updates the display as you save files:

```shell
pnpm tsc --watch
```

### Testing

[Vitest](https://vitest.dev) is used for tests.
You can run it locally on the command-line:

```shell
pnpm test
```

It will run in watch mode by default and re-run tests when it detects changes to the file system.

#### Against a real Slack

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

### Deployment

The project uses [release-please](https://github.com/googleapis/release-please) to automatically create new releases and update the CHANGELOG.

To make this work, we need to follow the [Conventional Commits](https://www.conventionalcommits.org/en/v1.0.0/) specification.

The most important prefixes you should have in mind are:

- `fix:` which represents bug fixes, and correlates to a SemVer patch.
- `feat:` which represents a new feature, and correlates to a SemVer minor.
- `feat!:`, or `fix!:`, `refactor!:`, etc., which represent a breaking change (indicated by the !) and will result in a SemVer major.

It's fine if you don't follow the convention yourself for the commits. If you open a pull request, only its title matters. That's what will be used to create the merge commit for release-please to pick up.

## Contributors

<!-- ALL-CONTRIBUTORS-LIST:START - Do not remove or modify this section -->
<!-- prettier-ignore-start -->
<!-- markdownlint-disable -->
<table>
  <tbody>
    <tr>
      <td align="center" valign="top" width="14.28%"><a href="https://nicoespeon.com/"><img src="https://avatars0.githubusercontent.com/u/1094774?v=4&size=100" width="100px" height="100px" alt="Nicolas Carlo"/><br /><sub><b>Nicolas Carlo</b></sub></a><br /><a href="#ideas-nicoespeon" title="Ideas, Planning, & Feedback">🤔</a> <a href="https://github.com/nicoespeon/md-to-slack/commits?author=nicoespeon" title="Code">💻</a> <a href="https://github.com/nicoespeon/md-to-slack/commits?author=nicoespeon" title="Documentation">📖</a> <a href="https://github.com/nicoespeon/md-to-slack/pulls?q=is%3Apr+reviewed-by%3Anicoespeon" title="Reviewed Pull Requests">👀</a> <a href="#question-nicoespeon" title="Answering Questions">💬</a></td>
      <td align="center" valign="top" width="14.28%"><a href="https://matthewbuck.com"><img src="https://avatars.githubusercontent.com/u/2220?v=4&size=100" width="100px" height="100px" alt="Matt Buck"/><br /><sub><b>Matt Buck</b></sub></a><br /><a href="https://github.com/nicoespeon/md-to-slack/commits?author=techpeace" title="Code">💻</a></td>
      <td align="center" valign="top" width="14.28%"><a href="https://github.com/MattMencel"><img src="https://avatars.githubusercontent.com/u/78883?v=4&size=100" width="100px" height="100px" alt="Matt Mencel"/><br /><sub><b>Matt Mencel</b></sub></a><br /><a href="https://github.com/nicoespeon/md-to-slack/issues?q=author%3AMattMencel" title="Bug reports">🐛</a></td>
      <td align="center" valign="top" width="14.28%"><a href="https://github.com/trackoor"><img src="https://avatars.githubusercontent.com/u/55851864?v=4&size=100" width="100px" height="100px" alt="trackoor"/><br /><sub><b>trackoor</b></sub></a><br /><a href="https://github.com/nicoespeon/md-to-slack/issues?q=author%3Atrackoor" title="Bug reports">🐛</a></td>
    </tr>
  </tbody>
  <tfoot>
    <tr>
      <td align="center" size="13px" colspan="7">
        <img src="https://raw.githubusercontent.com/all-contributors/all-contributors-cli/1b8533af435da9854653492b1327a23a4dbd0a10/assets/logo-small.svg">
          <a href="https://all-contributors.js.org/docs/en/bot/usage">Add your contributions</a>
        </img>
      </td>
    </tr>
  </tfoot>
</table>

<!-- markdownlint-restore -->
<!-- prettier-ignore-end -->

<!-- ALL-CONTRIBUTORS-LIST:END -->
