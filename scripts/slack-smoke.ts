import { markdownToSlack, markdownToSlackBlocks } from "../src/index.js";

async function main() {
  const isDryRun = process.argv.includes("--dry-run");
  const only = process.argv
    .find((argument) => argument.startsWith(ONLY_FLAG))
    ?.slice(ONLY_FLAG.length);
  const selectedCases = cases.filter(({ name }) => name.includes(only ?? ""));
  const token = process.env.SLACK_BOT_TOKEN;
  const channel = process.env.SLACK_CHANNEL;

  if (isDryRun) {
    console.table(
      selectedCases.map(({ name, expected, payload }) => ({
        name,
        expected,
        blocks: payload.blocks?.length ?? "text only",
      })),
    );
    return;
  }

  if (!token || !channel) {
    console.error(
      "Set SLACK_BOT_TOKEN and SLACK_CHANNEL (in a .env file or the shell).",
    );
    process.exitCode = 1;
    return;
  }

  const post = (payload: Payload) => postMessage({ token, channel, payload });
  const results = await selectedCases.reduce<Promise<Result[]>>(
    async (previous, testCase) => [
      ...(await previous),
      await run(testCase, post),
    ],
    Promise.resolve([]),
  );

  console.table(results);
  const hasSurprise = results.some(({ verdict }) => verdict === SURPRISE);
  process.exitCode = hasSurprise ? 1 : 0;
}

async function run(
  { name, expected, payload }: SmokeCase,
  post: (payload: Payload) => Promise<Outcome>,
): Promise<Result> {
  await post({ text: `▶️ *${name}* (expected: ${expected})` });
  const outcome = await post(payload);
  const got = outcome.ok ? "accepted" : "rejected";

  return {
    name,
    expected,
    got,
    verdict: expected === "unknown" || expected === got ? "ok" : SURPRISE,
    error: outcome.ok ? "" : outcome.error,
  };
}

const SURPRISE = "SURPRISE";
const ONLY_FLAG = "--only=";

async function postMessage({
  token,
  channel,
  payload,
}: {
  token: string;
  channel: string;
  payload: Payload;
}): Promise<Outcome> {
  // Slack allows about one message per second per channel.
  await new Promise((resolve) => setTimeout(resolve, 1100));

  const response = await fetch("https://slack.com/api/chat.postMessage", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json; charset=utf-8",
    },
    body: JSON.stringify({ channel, ...payload }),
  });
  const body: unknown = await response.json();

  if (isRecord(body) && body.ok === true) {
    return { ok: true };
  }

  const error = isRecord(body) ? String(body.error) : "unreadable response";
  const details =
    isRecord(body) && isRecord(body.response_metadata)
      ? JSON.stringify(body.response_metadata.messages)
      : "";
  return { ok: false, error: [error, details].filter(Boolean).join(" ") };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function blocksFrom(markdown: string): Payload {
  return rawBlocks(markdownToSlackBlocks(markdown));
}

function rawBlocks(blocks: readonly unknown[]): Payload {
  return { blocks, text: "md-to-slack smoke test" };
}

function textFrom(markdown: string): Payload {
  return { text: markdownToSlack(markdown) };
}

function section(text: string) {
  return { type: "section", text: { type: "mrkdwn", text } };
}

function header(text: string) {
  return { type: "header", text: { type: "plain_text", text } };
}

function table(rows: string[][]) {
  return {
    type: "table",
    rows: rows.map((row) => row.map((text) => ({ type: "raw_text", text }))),
  };
}

function markdownTable([head, ...body]: string[][]) {
  const toLine = (cells: string[]) => `| ${cells.join(" | ")} |`;
  const separator = (head ?? []).map(() => "-");
  return [head ?? [], separator, ...body].map(toLine).join("\n");
}

function grid(rows: number, columns: number, cell: string) {
  return Array.from({ length: rows }, () =>
    Array.from({ length: columns }, () => cell),
  );
}

const IMAGE_URL =
  "https://raw.githubusercontent.com/nicoespeon/md-to-slack/main/assets/md2slack-logo.png";

const cases: SmokeCase[] = [
  {
    name: "blocks: every block type in one message",
    expected: "accepted",
    payload: blocksFrom(
      [
        "# Weekly report",
        "Sales are **up**, see the [dashboard](https://example.com).",
        "- one\n- two\n  - nested",
        "> A quote",
        "```js\nconst a = 1;\n```",
        "---",
        `![Logo](${IMAGE_URL})`,
        "| Region | Sales |\n| :-- | --: |\n| North | 120 |\n| South | 80 |",
        "## Next steps",
        "### Deeper heading stays bold",
        "The end.",
      ].join("\n\n"),
    ),
  },
  {
    name: "table: two tables in one message",
    expected: "accepted",
    payload: blocksFrom(
      [
        markdownTable([
          ["a", "b"],
          ["1", "2"],
        ]),
        markdownTable([
          ["c", "d"],
          ["3", "4"],
        ]),
      ].join("\n\n"),
    ),
  },
  {
    name: "table: empty cells sent as a space",
    expected: "accepted",
    payload: blocksFrom("| a | |\n| - | - |\n| | 2 |"),
  },
  {
    name: "table: left, center and right columns",
    expected: "accepted",
    payload: blocksFrom(
      "| left | center | right |\n| :-- | :-: | --: |\n| 1 | 2 | 3 |",
    ),
  },
  {
    name: "table: 100 rows, 20 columns, 10,000 characters",
    expected: "accepted",
    payload: blocksFrom(markdownTable(grid(100, 20, "abcde"))),
  },
  {
    name: "table: one table of 10,001 characters (hand-built)",
    expected: "rejected",
    payload: rawBlocks([table([["a".repeat(10_001)]])]),
  },
  {
    name: "table: two tables adding up to 10,001 characters (hand-built)",
    expected: "rejected",
    payload: rawBlocks([
      table([["a".repeat(5000)]]),
      table([["b".repeat(5001)]]),
    ]),
  },
  {
    name: "probe: two tables of 10,000 characters each (hand-built)",
    expected: "unknown",
    payload: rawBlocks([
      table(grid(10, 1, "a".repeat(1000))),
      table(grid(10, 1, "b".repeat(1000))),
    ]),
  },
  {
    name: "table: 101 rows (hand-built)",
    expected: "rejected",
    payload: rawBlocks([table(grid(101, 1, "a"))]),
  },
  {
    name: "table: 21 columns (hand-built)",
    expected: "rejected",
    payload: rawBlocks([table(grid(2, 21, "a"))]),
  },
  {
    name: "table: empty cell text (hand-built)",
    expected: "rejected",
    payload: rawBlocks([table([["a", ""]])]),
  },
  {
    name: "header: 150 characters",
    expected: "accepted",
    payload: blocksFrom(`# ${"a".repeat(150)}`),
  },
  {
    name: "header: 151 characters (hand-built)",
    expected: "rejected",
    payload: rawBlocks([header("a".repeat(151))]),
  },
  {
    name: "header: entity, inline HTML and emoji shortcode",
    expected: "accepted",
    payload: blocksFrom("# A &amp; B <b>bold</b> :tada: & done"),
  },
  {
    name: "image: alt, then title, then default alt",
    expected: "accepted",
    payload: blocksFrom(
      [
        `![Logo](${IMAGE_URL})`,
        `![](${IMAGE_URL} "From the title")`,
        `![](${IMAGE_URL})`,
      ].join("\n\n"),
    ),
  },
  {
    name: "image: alt made of one space",
    expected: "unknown",
    payload: blocksFrom(`![ ](${IMAGE_URL})`),
  },
  {
    name: "image: URL with a query string and an encoded space",
    expected: "unknown",
    payload: blocksFrom(`![Logo](<${IMAGE_URL}?a=1&amp;b=x y>)`),
  },
  {
    name: "image: svg, a format Slack is not said to display",
    expected: "unknown",
    payload: blocksFrom(
      "![Badge](https://img.shields.io/npm/v/md-to-slack.svg)",
    ),
  },
  {
    name: "probe: svg hosted on GitHub",
    expected: "unknown",
    payload: blocksFrom(
      "![Logo](https://raw.githubusercontent.com/all-contributors/all-contributors-cli/1b8533af435da9854653492b1327a23a4dbd0a10/assets/logo-small.svg)",
    ),
  },
  {
    name: "probe: png served by shields.io",
    expected: "unknown",
    payload: blocksFrom(
      "![Badge](https://img.shields.io/npm/v/md-to-slack.png)",
    ),
  },
  {
    name: "probe: png that does not exist",
    expected: "unknown",
    payload: blocksFrom(`![Missing](${IMAGE_URL}.missing.png)`),
  },
  {
    name: "section: 3,000 characters",
    expected: "accepted",
    payload: blocksFrom("a".repeat(3000)),
  },
  {
    name: "section: 3,001 characters (hand-built)",
    expected: "rejected",
    payload: rawBlocks([section("a".repeat(3001))]),
  },
  {
    name: "section: 1,500 emoji, 3,000 UTF-16 units",
    expected: "accepted",
    payload: blocksFrom("😀".repeat(1500)),
  },
  {
    name: "section: 3,000 emoji, 6,000 UTF-16 units (hand-built)",
    expected: "unknown",
    payload: rawBlocks([section("😀".repeat(3000))]),
  },
  {
    name: "section: text over 3,000 characters is split",
    expected: "accepted",
    payload: blocksFrom(
      [
        "a ".repeat(1200),
        `\`\`\`js\n${"const b = 2;\n".repeat(300)}\`\`\``,
        "The end.",
      ].join("\n\n"),
    ),
  },
  {
    name: "blocks: leftovers",
    expected: "accepted",
    payload: blocksFrom(
      [
        "Header on  \ntwo lines\n===\nText right after the header",
        `# ![Logo](${IMAGE_URL})`,
        `${"a".repeat(2998)}& the entity straddles the cut`,
      ].join("\n\n"),
    ),
  },
  {
    name: "blocks: table with rich cells",
    expected: "accepted",
    payload: blocksFrom(
      [
        "| Cell | Content |",
        "| - | - |",
        "| plain | Alice |",
        "| bold | **Alice** |",
        "| italic | _Alice_ |",
        "| strikethrough | ~~Alice~~ |",
        "| code | `&amp; <b>` |",
        "| link | see the [guide](https://example.com/a?b=1&c=2) |",
        "| bold link | [**guide**](https://example.com) |",
        "| bold and italic | ***Alice*** |",
        `| image | ![Logo](${IMAGE_URL}) |`,
        "| characters | **a** & b < c > d |",
        "| line break | one<br>**two** |",
        "| email | me@example.com |",
        "| relative link | [guide](/docs) |",
        "| empty | |",
      ].join("\n"),
    ),
  },
  {
    name: "message: 50 blocks",
    expected: "accepted",
    payload: blocksFrom(
      Array.from({ length: 25 }, (_, i) => `Paragraph ${i + 1}`).join(
        "\n\n---\n\n",
      ) + "\n\n---",
    ),
  },
  {
    name: "message: 51 blocks",
    expected: "rejected",
    payload: blocksFrom(
      Array.from({ length: 26 }, (_, i) => `Paragraph ${i + 1}`).join(
        "\n\n---\n\n",
      ),
    ),
  },
  {
    name: "text: headings, image and a table in a code block",
    expected: "accepted",
    payload: textFrom(
      [
        "# Title with **bold**",
        `Image: ![Logo](${IMAGE_URL})`,
        "| Region | Sales |\n| :-- | --: |\n| North | 120 |\n| South | 80 |",
      ].join("\n\n"),
    ),
  },
  {
    name: "text: table with a fence in a cell",
    expected: "accepted",
    payload: textFrom(
      ["| Syntax | Meaning |", "| - | - |", "| `` ``` `` | code fence |"].join(
        "\n",
      ),
    ),
  },
  {
    name: "text: list items with several blocks",
    expected: "accepted",
    payload: textFrom(
      [
        "- first",
        "",
        "  continuation paragraph",
        "",
        "  ```js",
        "  const a = 1;",
        "  ```",
        "  - nested",
        "- [ ] todo",
        "- [x] done",
      ].join("\n"),
    ),
  },
  {
    name: "text: list leftovers",
    expected: "accepted",
    payload: textFrom(
      [
        "- item with",
        "  a continuation line",
        "  - nested item with",
        "    a continuation line",
        "- - nested list on the marker line",
        "  - second nested item",
        "- <div>html block</div>",
        "  - nested list after html",
        "",
        "1. ordered item with",
        "   a continuation line",
        "   - nested item",
        "",
        "   second paragraph",
        "",
        "- item with a hard break  ",
        "  after the break",
        "",
        "10. item ten with a hard break  ",
        "    after the break",
        "    - nested item",
      ].join("\n"),
    ),
  },
  {
    name: "text: blocks written without a blank line between them",
    expected: "accepted",
    payload: textFrom(
      [
        "Paragraph",
        "# Heading",
        "- item",
        "> quote",
        "```",
        "code",
        "```",
        "After the code",
        "***",
      ].join("\n"),
    ),
  },
  {
    name: "text: quotes spanning several lines",
    expected: "accepted",
    payload: textFrom(
      [
        "> first line of the quote\n> second line of the quote",
        "> - item in the quote\n> - other item in the quote",
        "> first paragraph of the quote\n>\n> second paragraph of the quote",
        "> ```\n> code in the quote\n> ```",
        "Paragraph after the quotes",
      ].join("\n\n"),
    ),
  },
  {
    name: "probe: code block in a quote, every line marked (hand-built)",
    expected: "unknown",
    payload: {
      text: "> ```\n> code in the quote\n> ```\n\nParagraph after the quote",
    },
  },
  {
    name: "text: entities written in the Markdown",
    expected: "accepted",
    payload: textFrom(
      [
        "Tom &amp; Jerry, 1 &lt; 2, say &quot;hi&quot;, &copy; 2026, a & b < c",
        "non&nbsp;breaking, dash &mdash; it&#39;s &#x27;quoted&#x27; and so on&hellip;",
        "Unknown: &foo; and not bold: &#60;b&#62;",
        "Inline code: `&amp;` and `<a>` and `a & b`",
        "```\n&amp; <b>bold</b> & <https://example.com>\n```",
      ].join("\n\n"),
    ),
  },
  {
    name: "blocks: entities in a header, an alt and table cells",
    expected: "accepted",
    payload: blocksFrom(
      [
        "# A &amp; B and C & D &copy; &lt;",
        `![E &amp; F &copy;](${IMAGE_URL})`,
        "| G &amp; H &copy; | I & J |\n| - | - |\n| `&amp;` | <b>x</b> &mdash; |",
      ].join("\n\n"),
    ),
  },
  {
    name: "blocks: long line with a link and a word at the cut",
    expected: "accepted",
    payload: blocksFrom(
      [
        "word ".repeat(598),
        "[a link at the first cut](https://example.com) ",
        "word ".repeat(590),
        "aLongWordAtTheSecondCutXYZ end",
      ].join(""),
    ),
  },
  {
    name: "text: hard line breaks",
    expected: "accepted",
    payload: textFrom(
      [
        "plain one  \nplain two",
        "**bold one  \nbold two**",
        "_italic one  \nitalic two_",
        "~~struck one  \nstruck two~~",
        "[link one  \nlink two](https://example.com)",
        "- item one  \n  item two",
      ].join("\n\n"),
    ),
  },
  {
    name: "text: inline leftovers",
    expected: "accepted",
    payload: textFrom(
      [
        "**bold before `code one\ncode two` bold after**",
        "[link with a query](https://www.google.com/search?q=slack&hl=en)",
        "<https://www.google.com/search?q=slack&hl=en>",
        "before [link without URL]() and ![image without URL]() after",
      ].join("\n\n"),
    ),
  },
  {
    name: "text: small leftovers",
    expected: "accepted",
    payload: textFrom(
      [
        "text <br> more",
        "**bold <br> more**",
        "- item <br> more",
        "| Link |\n| - |\n| [link]() |\n| [docs](https://example.com) |",
      ].join("\n\n"),
    ),
  },
  {
    name: "blocks: br in a header",
    expected: "accepted",
    payload: blocksFrom("# Title<br>more\n\nParagraph after the header"),
  },
  {
    name: "text: raw HTML is shown as written",
    expected: "accepted",
    payload: textFrom(
      [
        "A paragraph with <b>bold</b> in it",
        "<div>x</div>",
        "<!-- a comment -->",
        "<!channel onclick=x> and [a link](!channel) must not mention anyone",
      ].join("\n\n"),
    ),
  },
  {
    name: "text: <!channel> mentions the channel, its code span shows as text",
    expected: "accepted",
    payload: textFrom("<!channel> is a **mention**, `<!channel>` is not"),
  },
  {
    name: "blocks: raw HTML in a header and a table",
    expected: "accepted",
    payload: blocksFrom(
      [
        "# <!channel> title",
        "| Plain | Bold |\n| - | - |\n| <!here> | **<!channel>** |",
      ].join("\n\n"),
    ),
  },
];

type SmokeCase = {
  name: string;
  expected: Expectation;
  payload: Payload;
};

// "unknown": Slack's docs don't say, the run is how we find out.
type Expectation = "accepted" | "rejected" | "unknown";

type Payload = { text: string; blocks?: readonly unknown[] };

type Outcome = { ok: true } | { ok: false; error: string };

type Result = {
  name: string;
  expected: Expectation;
  got: "accepted" | "rejected";
  verdict: string;
  error: string;
};

// Types only prove our blocks compile. This sends them to a real workspace.
// Called last: the cases above must be defined first.
await main();
