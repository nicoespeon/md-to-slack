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

Slack formats text with its own syntax, [mrkdwn](https://docs.slack.dev/messaging/formatting-message-text). Markdown sent where Slack expects mrkdwn shows up with its `**` and its `#`.

This library converts [Markdown](https://daringfireball.net/projects/markdown/) and [GitHub Flavored Markdown](https://github.github.com/gfm/) into mrkdwn, or into [Block Kit](https://docs.slack.dev/block-kit) blocks to show what mrkdwn can't: tables, images, headers and dividers.

## ✨ Usage

```shell
npm i md-to-slack
```

```js
import { markdownToSlack } from "md-to-slack";

const slackText = markdownToSlack("Hello **World**! How are you _today_?");
// => "Hello *World*! How are you _today_?"
```

### 🧭 Which function should I use?

Use `markdownToSlack()` when you just need text in Slack's syntax. It returns a string that works wherever Slack takes mrkdwn, like the `text` of a message or of a `section` block.

Use `markdownToSlackBlocks()` to post a message that shows real tables, images, headers and dividers. It returns Block Kit blocks, so its output follows what Block Kit accepts and can change when Slack changes it.

Both take a Markdown string. Here is how they differ:

|                  | `markdownToSlack()`          | `markdownToSlackBlocks()`    |
| ---------------- | ---------------------------- | ---------------------------- |
| Returns          | A mrkdwn string              | An array of Block Kit blocks |
| Tables           | Aligned text in a code block | `table` block                |
| Images           | Link to the image            | `image` block                |
| Headings         | Bold text                    | `header` block               |
| Horizontal rules | Left as written              | `divider` block              |

### 💬 mrkdwn output

`markdownToSlack()` returns a mrkdwn string. All of the [basic Markdown syntax](https://www.markdownguide.org/basic-syntax/) is supported. mrkdwn can't render everything though, so a few things are converted to the closest equivalent:

- Headings (`#`, `##`, etc.) are rendered in bold.
- Images are converted into a link to the image, labelled with its alt text.
- Bulleted lists are rendered with `•`, because Slack would display the dash as written.
- GitHub Flavored Markdown checkboxes are converted into an emoji (☐ or ☒).
- Tables are rendered as aligned text in a code block. Cells are plain text: formatting is dropped and links are written `text (url)`.
  - A code fence (` ``` `) written in a cell would close that code block, so an invisible character is inserted between its backticks.
- The language of a code block is dropped, because Slack would display it as a line of code.
- Horizontal rules (`---`) are left as written.
- HTML tags are shown as written, except `<br>` which is a line break.
- HTML entities like `&copy;` are converted into their character.

### 🧩 Block Kit output

`markdownToSlackBlocks()` returns an array of [Block Kit](https://docs.slack.dev/block-kit) blocks:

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

| Markdown                                                                                        | Block     |
| ----------------------------------------------------------------------------------------------- | --------- |
| `#` and `##` headings                                                                           | `header`  |
| Horizontal rule                                                                                 | `divider` |
| Image alone in its paragraph, with an `http(s)` URL ending in `.png`, `.jpg`, `.jpeg` or `.gif` | `image`   |
| Table                                                                                           | `table`   |
| Everything else (paragraphs, lists, quotes, code, etc.)                                         | `section` |

Everything else is rendered as mrkdwn, exactly like `markdownToSlack()` does. Consecutive text is merged into a single `section`.

A few remarks:

- Only top-level elements become blocks. A table or an image nested in a list or a quote is rendered as mrkdwn.
- `###` headings and deeper are rendered in bold, so your message keeps two levels of titles.
- An image alone in a `#` or `##` heading becomes an `image` block too.
- The cells of a `table` block keep their bold, italic, strikethrough, inline code and links. An image in a cell is a link to the image. A link that is not a web or email address is written `text (url)`.
- Any other image is rendered as a link: `.png`, `.jpg`, `.jpeg` and `.gif` are the formats Slack displays.

#### Slack limits

Slack rejects blocks that are too big. `markdownToSlackBlocks()` handles these limits for you:

- A `section` is limited to 3,000 characters. Longer text is split into several sections, between two lines when it can, between two words otherwise.
- A `header` is limited to 150 characters. A longer heading is rendered in bold instead.
- A `table` is limited to 100 rows and 20 columns, and all the tables of a message to 10,000 characters. A table that doesn't fit is rendered as aligned text in a code block instead.

Two limits are left to you:

- A message can't have more than 50 blocks. If your Markdown can get that long, split the returned array into several messages.
- Slack downloads the images when you post the message. If one can't be reached, like a dead or private link, Slack rejects the whole message.

#### TypeScript

`md-to-slack` doesn't depend on any Slack package, so it can't conflict with the version of the SDK you use. Blocks have their own `SlackBlock` type, which is checked against Slack's official types in CI. You can pass them as-is to [bolt](https://github.com/slackapi/bolt-js) or [@slack/web-api](https://www.npmjs.com/package/@slack/web-api).

```ts
import { markdownToSlackBlocks, type SlackBlock } from "md-to-slack";

const blocks: SlackBlock[] = markdownToSlackBlocks(markdown);
```

### 🦺 Security consideration

`md-to-slack` escapes the characters Slack interprets (`&`, `<` and `>`) in text, code and HTML. HTML tags are shown as written, and nothing becomes a link that was not written as one.

Slack mentions written in the Markdown are kept, and they will notify: `<!channel>`, `<!here>`, `<!everyone>`, a user `<@U012AB3CD>`, a channel `<#C123ABC456>` or a user group `<!subteam^SAZ94GDB8>`. They are shown as written in code, in the text of a link and inside an HTML tag. So are they where Slack takes no mrkdwn: a header, a table or an image block. To show one as text anywhere else, write `\<!channel>`.

A plain `@channel` is not converted: it stays text.

Links written in Markdown are kept as links, and they can point anywhere. If your Markdown comes from an external source, check its links and its mentions before sending it to Slack.

## 🤔 Why not Slack's own Markdown support?

Slack can render standard Markdown itself, in two ways: the [`markdown_text` argument](https://docs.slack.dev/reference/methods/chat.postMessage) of `chat.postMessage`, and the [`markdown` block](https://docs.slack.dev/reference/block-kit/blocks/markdown-block).

If that does the job for you, use it: you don't need this library. Slack's rendering even does things `md-to-slack` doesn't, like syntax highlighting in code blocks and task lists with checkboxes.

`md-to-slack` helps when:

- **You need mrkdwn.** Slack's Markdown support is the `markdown_text` argument and the `markdown` block. The rest of Slack uses mrkdwn, like the `text` of a `section` block.
- **You want images displayed.** Slack turns a Markdown image into a link. `markdownToSlackBlocks()` returns an `image` block.
- **Your content is long.** `markdown_text` is limited to 12,000 characters, and so are all the `markdown` blocks of a payload together. `markdownToSlackBlocks()` splits long text into sections that fit, and returns an array you can spread over several messages.
- **You want to know what is sent.** Slack translates a `markdown` block when it receives it, and one block "may become several blocks after translation". `markdown_text` can't be combined with `blocks` or `text` either. Here you get the blocks before you post them: you can test them, count them and mix them with your own.

Another library, [mack](https://github.com/tryfabric/mack), also converts Markdown to Block Kit blocks.

## 🧑‍💻 Contributing

Bug reports, ideas and pull requests are welcome: have a look at the [issues](https://github.com/nicoespeon/md-to-slack/issues) to see what is open. [CONTRIBUTING.md](CONTRIBUTING.md) explains how to set up the project, run the checks and get a change released.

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
