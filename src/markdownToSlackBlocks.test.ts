import type { KnownBlock } from "@slack/types";
import { describe, expect, test } from "vitest";
import { markdownToSlackBlocks } from "./index.js";

// `pnpm tsc` fails here when our block types drift from the ones Slack publishes.
const _blocksAcceptedBySlack: KnownBlock[] = markdownToSlackBlocks("");

describe("Markdown to Slack blocks", () => {
  test("renders a paragraph as a section", () => {
    const result = markdownToSlackBlocks("Hello world!");

    expect(result).toEqual([section("Hello world!")]);
  });

  test("renders inline formatting as mrkdwn", () => {
    const result = markdownToSlackBlocks(
      "Hello **world**, see [docs](https://example.com)",
    );

    expect(result).toEqual([
      section("Hello *world*, see <https://example.com|docs>"),
    ]);
  });

  test("keeps a Slack mention in a section, so that Slack notifies", () => {
    const result = markdownToSlackBlocks("<!channel> the build is **done**");
    expect(result).toEqual([
      {
        type: "section",
        text: { type: "mrkdwn", text: "<!channel> the build is *done*" },
      },
    ]);
  });

  test("shows a Slack mention as written where Slack takes no mrkdwn", () => {
    const result = markdownToSlackBlocks(
      [
        "# <!here> release",
        "![<!here>](https://example.com/a.png)",
        "| a | b |\n| - | - |\n| <!here> | **<@U012AB3CD>** |",
      ].join("\n\n"),
    );
    expect(result).toEqual([
      { type: "header", text: { type: "plain_text", text: "<!here> release" } },
      {
        type: "image",
        image_url: "https://example.com/a.png",
        alt_text: "<!here>",
      },
      {
        type: "table",
        rows: [
          [
            { type: "raw_text", text: "a" },
            { type: "raw_text", text: "b" },
          ],
          [
            { type: "raw_text", text: "<!here>" },
            {
              type: "rich_text",
              elements: [
                {
                  type: "rich_text_section",
                  elements: [
                    {
                      type: "text",
                      text: "<@U012AB3CD>",
                      style: { bold: true },
                    },
                  ],
                },
              ],
            },
          ],
        ],
      },
    ]);
  });

  test("merges consecutive text into one section, between the blocks that stand alone", () => {
    const markdown = [
      "# Title",
      "",
      "A paragraph.",
      "",
      "- one",
      "- two",
      "",
      "> quote",
      "",
      "```js",
      "const a = 1;",
      "",
      "const b = 2;",
      "```",
      "",
      "---",
      "",
      "![alt](https://example.com/cat.png)",
      "",
      "| a | b |",
      "| - | - |",
      "| 1 | 2 |",
    ].join("\n");

    const result = markdownToSlackBlocks(markdown);

    const text = [
      "A paragraph.",
      "",
      "• one",
      "• two",
      "",
      "> quote",
      "",
      "```",
      "const a = 1;",
      "",
      "const b = 2;",
      "```",
    ].join("\n");
    expect(result).toEqual([
      header("Title"),
      section(text),
      divider(),
      image("https://example.com/cat.png", "alt"),
      table([
        ["a", "b"],
        ["1", "2"],
      ]),
    ]);
  });

  test("renders a table as a table block, the header row first", () => {
    const markdown = ["| a | b |", "| - | - |", "| 1 | 2 |", "| 3 | 4 |"].join(
      "\n",
    );

    const result = markdownToSlackBlocks(markdown);

    expect(result).toEqual([
      table([
        ["a", "b"],
        ["1", "2"],
        ["3", "4"],
      ]),
    ]);
  });

  test.each([
    ["**Alice**", { bold: true }],
    ["_Alice_", { italic: true }],
    ["~~Alice~~", { strike: true }],
    ["`Alice`", { code: true }],
  ])("renders %s in a cell of a table with its style", (cell, style) => {
    const markdown = ["| Name |", "| - |", `| ${cell} |`].join("\n");

    const result = markdownToSlackBlocks(markdown);

    expect(result).toEqual([
      table([["Name"], [richText({ type: "text", text: "Alice", style })]]),
    ]);
  });

  test("renders the text around a style in a cell of a table without it", () => {
    const markdown = ["| Name |", "| - |", "| Hi **Alice**! |"].join("\n");

    const result = markdownToSlackBlocks(markdown);

    expect(result).toEqual([
      table([
        ["Name"],
        [
          richText(
            { type: "text", text: "Hi " },
            { type: "text", text: "Alice", style: { bold: true } },
            { type: "text", text: "!" },
          ),
        ],
      ]),
    ]);
  });

  test("combines the nested styles of a cell of a table", () => {
    const markdown = ["| Name |", "| - |", "| **A _B_ ~~`C`~~** |"].join("\n");

    const result = markdownToSlackBlocks(markdown);

    expect(result).toEqual([
      table([
        ["Name"],
        [
          richText(
            { type: "text", text: "A ", style: { bold: true } },
            { type: "text", text: "B", style: { bold: true, italic: true } },
            { type: "text", text: " ", style: { bold: true } },
            {
              type: "text",
              text: "C",
              style: { bold: true, strike: true, code: true },
            },
          ),
        ],
      ]),
    ]);
  });

  test("renders an entity written in a cell of a table as its character", () => {
    const markdown = ["| A &amp; B |", "| - |", "| **A** &lt; B |"].join("\n");

    const result = markdownToSlackBlocks(markdown);

    expect(result).toEqual([
      table([
        ["A & B"],
        [
          richText(
            { type: "text", text: "A", style: { bold: true } },
            { type: "text", text: " < B" },
          ),
        ],
      ]),
    ]);
  });

  test("renders the code of a cell of a table as written", () => {
    const markdown = ["| Code |", "| - |", "| `&amp; <b>` |"].join("\n");

    const result = markdownToSlackBlocks(markdown);

    expect(result).toEqual([
      table([
        ["Code"],
        [richText({ type: "text", text: "&amp; <b>", style: { code: true } })],
      ]),
    ]);
  });

  test("renders a link in a cell of a table as a link", () => {
    const markdown = [
      "| Docs |",
      "| - |",
      "| See the [guide](https://example.com/a?b=1&amp;c=2) |",
    ].join("\n");

    const result = markdownToSlackBlocks(markdown);

    expect(result).toEqual([
      table([
        ["Docs"],
        [
          richText(
            { type: "text", text: "See the " },
            {
              type: "link",
              url: "https://example.com/a?b=1&c=2",
              text: "guide",
            },
          ),
        ],
      ]),
    ]);
  });

  test.each([
    "**[guide](https://example.com)**",
    "[**guide**](https://example.com)",
  ])("renders %s in a cell of a table as a link in bold", (cell) => {
    const markdown = ["| Docs |", "| - |", `| ${cell} |`].join("\n");

    const result = markdownToSlackBlocks(markdown);

    expect(result).toEqual([
      table([
        ["Docs"],
        [
          richText({
            type: "link",
            url: "https://example.com",
            text: "guide",
            style: { bold: true },
          }),
        ],
      ]),
    ]);
  });

  test.each([
    ["https://example.com", "https://example.com", "https://example.com"],
    ["<https://example.com>", "https://example.com", "https://example.com"],
    ["me@example.com", "mailto:me@example.com", "me@example.com"],
    [
      "![cat](https://example.com/cat.png)",
      "https://example.com/cat.png",
      "cat",
    ],
    [
      "![](https://example.com/cat.png)",
      "https://example.com/cat.png",
      "https://example.com/cat.png",
    ],
    [
      "[![cat](https://example.com/cat.png)](https://example.com)",
      "https://example.com",
      "cat",
    ],
  ])("renders %s in a cell of a table as a link", (cell, url, text) => {
    const markdown = ["| Link |", "| - |", `| ${cell} |`].join("\n");

    const result = markdownToSlackBlocks(markdown);

    expect(result).toEqual([
      table([["Link"], [richText({ type: "link", url, text })]]),
    ]);
  });

  test.each([
    ["[guide]()", "guide"],
    ["[guide](/docs)", "guide (/docs)"],
    ["[guide](#usage)", "guide (#usage)"],
  ])(
    "renders %s in a cell of a table as text, for Slack only links to a web or email address",
    (cell, text) => {
      const markdown = ["| Link |", "| - |", `| ${cell} |`].join("\n");

      const result = markdownToSlackBlocks(markdown);

      expect(result).toEqual([table([["Link"], [text]])]);
    },
  );

  test("renders a <br> in a cell of a table as a line break", () => {
    const markdown = ["| Steps |", "| - |", "| one<br>two<br/>three |"].join(
      "\n",
    );

    const result = markdownToSlackBlocks(markdown);

    expect(result).toEqual([
      table([["Steps"], [richText({ type: "text", text: "one\ntwo\nthree" })]]),
    ]);
  });

  test("drops the spaces around a <br> in a cell of a table", () => {
    const markdown = ["| Steps |", "| - |", "| one <br> two |"].join("\n");

    const result = markdownToSlackBlocks(markdown);

    expect(result).toEqual([
      table([["Steps"], [richText({ type: "text", text: "one\ntwo" })]]),
    ]);
  });

  test("renders the other HTML of a cell of a table as written", () => {
    const markdown = ["| Name |", "| - |", "| <b>Alice</b> |"].join("\n");

    const result = markdownToSlackBlocks(markdown);

    expect(result).toEqual([table([["Name"], ["<b>Alice</b>"]])]);
  });

  test("aligns the columns of a table like the Markdown does", () => {
    const markdown = [
      "| a | b | c | d |",
      "| - | :- | :-: | -: |",
      "| 1 | 2 | 3 | 4 |",
    ].join("\n");

    const result = markdownToSlackBlocks(markdown);

    expect(result).toEqual([
      {
        ...table([
          ["a", "b", "c", "d"],
          ["1", "2", "3", "4"],
        ]),
        column_settings: [
          { align: "left" },
          { align: "left" },
          { align: "center" },
          { align: "right" },
        ],
      },
    ]);
  });

  test("renders an empty cell of a table as a space", () => {
    const markdown = ["| a | |", "| - | - |", "| | 2 |"].join("\n");

    const result = markdownToSlackBlocks(markdown);

    expect(result).toEqual([
      table([
        ["a", " "],
        [" ", "2"],
      ]),
    ]);
  });

  test("renders a table of 100 rows, 20 columns and 10,000 characters as a table block", () => {
    const row = Array<string>(20).fill("abcde");
    const rows = Array<string[]>(100).fill(row);
    const [header, ...body] = rows.map((cells) => `| ${cells.join(" | ")} |`);
    const separator = `|${" - |".repeat(20)}`;

    const result = markdownToSlackBlocks(
      [header, separator, ...body].join("\n"),
    );

    expect(result).toEqual([table(rows)]);
  });

  test("keeps a table over 100 rows in the text", () => {
    const markdown = [
      "| h |",
      "| - |",
      ...Array<string>(100).fill("| 1 |"),
    ].join("\n");

    const result = markdownToSlackBlocks(markdown);

    expect(result).toEqual([
      section(
        ["```", "h", "-", ...Array<string>(100).fill("1"), "```"].join("\n"),
      ),
    ]);
  });

  test("keeps a table over 20 columns in the text", () => {
    const markdown = [
      `|${" h |".repeat(21)}`,
      `|${" - |".repeat(21)}`,
      `|${" 1 |".repeat(21)}`,
    ].join("\n");

    const result = markdownToSlackBlocks(markdown);

    expect(result).toEqual([
      section(
        [
          "```",
          Array(21).fill("h").join(" | "),
          Array(21).fill("-").join("-|-"),
          Array(21).fill("1").join(" | "),
          "```",
        ].join("\n"),
      ),
    ]);
  });

  test("keeps a table in the text when the tables of the message would exceed 10,000 characters", () => {
    const cell = "a".repeat(1000);
    const rows = Array<string[]>(4).fill([cell]);
    const markdown = Array<string>(3).fill(toMarkdownTable(rows)).join("\n\n");
    const codeBlock = (...lines: string[]) =>
      ["```", ...lines, "```"].join("\n");

    const result = markdownToSlackBlocks(markdown);

    expect(result).toEqual([
      table(rows),
      table(rows),
      section(codeBlock(cell, "-".repeat(1000))),
      section(codeBlock(cell, cell)),
      section(codeBlock(cell)),
    ]);
  });

  test("counts the text and the address of a link in the 10,000 characters of the tables", () => {
    const url = "https://example.com";
    const link = { type: "link", url, text: "b" };
    const filler = "a".repeat(10_000 - 2 * (link.text.length + url.length));
    const markdown = [
      toMarkdownTable([[filler]]),
      toMarkdownTable([[`[b](${url})`]]),
      toMarkdownTable([[`[b](${url})`]]),
      toMarkdownTable([["c"]]),
    ].join("\n\n");

    const result = markdownToSlackBlocks(markdown);

    expect(result).toEqual([
      table([[filler]]),
      table([[richText(link)]]),
      table([[richText(link)]]),
      section(["```", "c", "-", "```"].join("\n")),
    ]);
  });

  test("cuts the text into a section before and after a table", () => {
    const markdown = [
      "Before",
      "",
      "| a |",
      "| - |",
      "| 1 |",
      "",
      "After",
      "",
      "The end",
    ].join("\n");

    const result = markdownToSlackBlocks(markdown);

    expect(result).toEqual([
      section("Before"),
      table([["a"], ["1"]]),
      section("After\n\nThe end"),
    ]);
  });

  test("keeps a table nested in a list in the text", () => {
    const markdown = ["- item", "", "  | a |", "  | - |", "  | 1 |"].join("\n");

    const result = markdownToSlackBlocks(markdown);

    expect(result).toEqual([
      section(["• item", "", "```", "a", "-", "1", "```"].join("\n")),
    ]);
  });

  test("starts the section at the first line with content", () => {
    const result = markdownToSlackBlocks("\n\n  \nHello world!\n\n");

    expect(result).toEqual([section("Hello world!")]);
  });

  test.each(["", "  \n\n\t\n"])("returns no block for %j", (markdown) => {
    const result = markdownToSlackBlocks(markdown);

    expect(result).toEqual([]);
  });

  test.each(["# Title", "## Title", "Title\n=====", "Title\n-----"])(
    "renders the heading %j as a header",
    (markdown) => {
      const result = markdownToSlackBlocks(markdown);

      expect(result).toEqual([header("Title")]);
    },
  );

  test("renders the text of a header without formatting nor escaping", () => {
    const result = markdownToSlackBlocks(
      "# A & B: **bold _nested_**, `code` and [the *docs*](https://example.com)",
    );

    expect(result).toEqual([header("A & B: bold nested, code and the docs")]);
  });

  test("renders an entity written in a header as its character, but not in code", () => {
    const result = markdownToSlackBlocks("# &copy; A &amp; B &lt; `&copy;`");

    expect(result).toEqual([header("© A & B < &copy;")]);
  });

  test("renders an image alone in a header as an image block", () => {
    const result = markdownToSlackBlocks(
      "# ![A cat](https://example.com/cat.png)",
    );

    expect(result).toEqual([image("https://example.com/cat.png", "A cat")]);
  });

  test("keeps the hard line break of a heading written on several lines", () => {
    const result = markdownToSlackBlocks("Title  \nmore\n===");

    expect(result).toEqual([header("Title\nmore")]);
  });

  test.each(["Title<br>more\n===", "# Title<br/>more", "# Title<br />more"])(
    "renders the <br> of the heading %j as a line break",
    (markdown) => {
      const result = markdownToSlackBlocks(markdown);

      expect(result).toEqual([header("Title\nmore")]);
    },
  );

  test("drops a <br> at the end of a header", () => {
    const result = markdownToSlackBlocks("# Title<br>");

    expect(result).toEqual([header("Title")]);
  });

  test("drops the spaces around a <br> in a header", () => {
    const result = markdownToSlackBlocks("# Title <br> more");

    expect(result).toEqual([header("Title\nmore")]);
  });

  test("keeps a heading over 150 characters in the text", () => {
    const longestHeader = "a".repeat(150);
    const tooLong = "b".repeat(151);

    const result = markdownToSlackBlocks(`# ${longestHeader}\n\n# ${tooLong}`);

    expect(result).toEqual([header(longestHeader), section(`*${tooLong}*`)]);
  });

  test("returns no header for a heading without text", () => {
    const result = markdownToSlackBlocks("#\n\nHello world!");

    expect(result).toEqual([section("Hello world!")]);
  });

  test("keeps a heading under the second level in the text", () => {
    const result = markdownToSlackBlocks("### Title");

    expect(result).toEqual([section("*Title*")]);
  });

  test("renders a horizontal rule as a divider between the sections around it", () => {
    const result = markdownToSlackBlocks("Above\n\n---\n\nBelow");

    expect(result).toEqual([section("Above"), divider(), section("Below")]);
  });

  test("keeps a heading and a horizontal rule nested in a quote in the text", () => {
    const result = markdownToSlackBlocks("> # Title\n>\n> ---");

    expect(result).toEqual([section("> *Title*\n>\n> ---")]);
  });

  describe("image alone in a paragraph", () => {
    test("renders an image block", () => {
      const result = markdownToSlackBlocks(
        "![A cat](https://example.com/cat.png)",
      );

      expect(result).toEqual([image("https://example.com/cat.png", "A cat")]);
    });

    test("uses the alt as plain text", () => {
      const result = markdownToSlackBlocks(
        "![A & **B** `c`](https://example.com/cat.png)",
      );

      expect(result).toEqual([image("https://example.com/cat.png", "A & B c")]);
    });

    test.each([
      "![A<br>cat](https://example.com/cat.png)",
      "![A  \ncat](https://example.com/cat.png)",
    ])("replaces the line break of the alt of %j with a space", (markdown) => {
      const result = markdownToSlackBlocks(markdown);

      expect(result).toEqual([image("https://example.com/cat.png", "A cat")]);
    });

    test("falls back on the title when the alt is empty", () => {
      const result = markdownToSlackBlocks(
        '![](https://example.com/cat.png "A cat &copy;")',
      );

      expect(result).toEqual([
        image("https://example.com/cat.png", "A cat ©"),
      ]);
    });

    test("falls back on a default alt when it has no alt nor title", () => {
      const result = markdownToSlackBlocks("![](https://example.com/cat.png)");

      expect(result).toEqual([image("https://example.com/cat.png", "Image")]);
    });

    test("truncates an alt over 2,000 characters", () => {
      const result = markdownToSlackBlocks(
        `![${"a".repeat(2001)}](https://example.com/cat.png)`,
      );

      expect(result).toEqual([
        image("https://example.com/cat.png", "a".repeat(2000)),
      ]);
    });

    test("ignores the whitespace around the image", () => {
      const result = markdownToSlackBlocks(
        "  ![A cat](https://example.com/cat.png)  ",
      );

      expect(result).toEqual([image("https://example.com/cat.png", "A cat")]);
    });

    test("encodes the URL", () => {
      const result = markdownToSlackBlocks(
        "![A cat](<https://example.com/a cat.png>)",
      );

      expect(result).toEqual([
        image("https://example.com/a%20cat.png", "A cat"),
      ]);
    });

    test.each(["&amp;", "&#38;"])(
      "decodes the ampersands of the URL: %s",
      (ampersand) => {
        const result = markdownToSlackBlocks(
          `![A cat](https://example.com/cat.png?w=1${ampersand}h=2)`,
        );

        expect(result).toEqual([
          image("https://example.com/cat.png?w=1&h=2", "A cat"),
        ]);
      },
    );

    test.each([
      ["an uppercase extension", "https://example.com/cat.PNG"],
      ["a query string and a fragment", "https://example.com/cat.png?w=1#top"],
      ["a jpg", "https://example.com/cat.jpg"],
      ["a jpeg", "https://example.com/cat.jpeg"],
      ["a gif", "https://example.com/cat.gif"],
    ])("renders an image block for %s", (_, url) => {
      const result = markdownToSlackBlocks(`![A cat](${url})`);

      expect(result).toEqual([image(url, "A cat")]);
    });

    test.each([
      [
        "with other content in its paragraph",
        "![A cat](https://example.com/cat.png) meows",
        "<https://example.com/cat.png|A cat> meows",
      ],
      [
        "wrapped in a link",
        "[![A cat](https://example.com/cat.png)](https://example.com)",
        "<https://example.com|A cat>",
      ],
      [
        "alone in a heading",
        "### ![A cat](https://example.com/cat.png)",
        "*<https://example.com/cat.png|A cat>*",
      ],
      ["whose URL is not http(s)", "![A cat](./cat.png)", "<./cat.png|A cat>"],
      [
        "in a format Slack can't display",
        "![A cat](https://example.com/cat.svg)",
        "<https://example.com/cat.svg|A cat>",
      ],
      [
        "whose extension is not at the end of the path",
        "![A cat](https://example.com/cat.png/details)",
        "<https://example.com/cat.png/details|A cat>",
      ],
      [
        "whose extension is only in the query string",
        "![A cat](https://example.com/cat?file=cat.png)",
        "<https://example.com/cat?file=cat.png|A cat>",
      ],
      [
        "whose extension is only in the fragment",
        "![A cat](https://example.com/cat#cat.png)",
        "<https://example.com/cat#cat.png|A cat>",
      ],
      [
        "whose extension is only in the host",
        "![A cat](https://example.png)",
        "<https://example.png|A cat>",
      ],
    ])("keeps as a link an image %s", (_, markdown, mrkdwn) => {
      const result = markdownToSlackBlocks(markdown);

      expect(result).toEqual([section(mrkdwn)]);
    });

    test("keeps as text an image whose URL is over 3,000 characters", () => {
      const url = `https://example.com/${"a".repeat(2981)}`;

      const result = markdownToSlackBlocks(`![A cat](${url})`);

      const link = `<${url}|A cat>`;
      expect(result).toEqual([
        section(link.slice(0, 3000)),
        section(link.slice(3000)),
      ]);
    });

    test("keeps as a link an image nested in another block", () => {
      const result = markdownToSlackBlocks(
        "- ![A cat](https://example.com/cat.png)",
      );

      expect(result).toEqual([
        section("• <https://example.com/cat.png|A cat>"),
      ]);
    });
  });

  describe("text over 3,000 characters", () => {
    test("splits between Markdown blocks", () => {
      const first = "a".repeat(2000);
      const second = "b".repeat(2000);

      const result = markdownToSlackBlocks(`${first}\n\n${second}`);

      expect(result).toEqual([section(first), section(second)]);
    });

    test("packs as many whole blocks as fit in a section", () => {
      const first = "a".repeat(1499);
      const second = "b".repeat(1499);
      const third = "c".repeat(10);

      const result = markdownToSlackBlocks(`${first}\n\n${second}\n\n${third}`);

      expect(result).toEqual([
        section(`${first}\n\n${second}`),
        section(third),
      ]);
    });

    test("doesn't split on a blank line inside a code block", () => {
      const paragraph = "a".repeat(2500);
      const code = ["```", "b".repeat(300), "", "c".repeat(300), "```"].join(
        "\n",
      );

      const result = markdownToSlackBlocks(`${paragraph}\n\n${code}`);

      expect(result).toEqual([section(paragraph), section(code)]);
    });

    test("splits a block that is too long on its line breaks", () => {
      const firstLine = "a".repeat(1500);
      const secondLine = "b".repeat(1400);
      const thirdLine = "c".repeat(1000);

      const result = markdownToSlackBlocks(
        `${firstLine}\n${secondLine}\n${thirdLine}`,
      );

      expect(result).toEqual([
        section(`${firstLine}\n${secondLine}`),
        section(thirdLine),
      ]);
    });

    test("splits a code block that is too long into code blocks, without its language", () => {
      const firstLine = "a".repeat(1500);
      const secondLine = "b".repeat(1491);
      const thirdLine = "c".repeat(1000);
      const codeBlock = (...lines: string[]) =>
        ["```", ...lines, "```"].join("\n");

      const result = markdownToSlackBlocks(
        ["```js", firstLine, secondLine, thirdLine, "```"].join("\n"),
      );

      expect(result).toEqual([
        section(codeBlock(firstLine, secondLine)),
        section(codeBlock(thirdLine)),
      ]);
    });

    test("cuts a line that is too long", () => {
      const result = markdownToSlackBlocks("a".repeat(7000));

      expect(result).toEqual([
        section("a".repeat(3000)),
        section("a".repeat(3000)),
        section("a".repeat(1000)),
      ]);
    });

    test("cuts a line that is too long before the escaped character it would cut in half", () => {
      const result = markdownToSlackBlocks(`${"a".repeat(2998)}&b`);

      expect(result).toEqual([section("a".repeat(2998)), section("&amp;b")]);
    });

    test("cuts a line that is too long between two words", () => {
      const result = markdownToSlackBlocks(
        `${"a".repeat(2990)} ${"b".repeat(20)}`,
      );

      expect(result).toEqual([
        section("a".repeat(2990)),
        section("b".repeat(20)),
      ]);
    });

    test("cuts a line that is too long inside a word that would not fit in a section anyway", () => {
      const result = markdownToSlackBlocks(`- ${"a".repeat(4000)}`);

      expect(result).toEqual([
        section(`• ${"a".repeat(2998)}`),
        section("a".repeat(1002)),
      ]);
    });

    test("cuts a line that is too long before the link whose text has the last whitespace", () => {
      const result = markdownToSlackBlocks(
        `${"a".repeat(2972)} [the docs](https://example.com)`,
      );

      expect(result).toEqual([
        section("a".repeat(2972)),
        section("<https://example.com|the docs>"),
      ]);
    });

    test("cuts a line that is too long before the link it would cut in half", () => {
      const result = markdownToSlackBlocks(
        `${"a".repeat(2990)}[docs](https://example.com) tail`,
      );

      expect(result).toEqual([
        section("a".repeat(2990)),
        section("<https://example.com|docs> tail"),
      ]);
    });

    test("cuts a line of code that is too long, leaving room for the fences", () => {
      const codeBlock = (code: string) => ["```", code, "```"].join("\n");

      const result = markdownToSlackBlocks(codeBlock("a".repeat(6000)));

      expect(result).toEqual([
        section(codeBlock("a".repeat(2992))),
        section(codeBlock("a".repeat(2992))),
        section(codeBlock("a".repeat(16))),
      ]);
    });

    test("splits a table over 10,000 characters into code blocks", () => {
      const header = "h".repeat(1001);
      const row = "a".repeat(1000);
      const table = [header, "-", ...Array<string>(9).fill(row)]
        .map((line) => `| ${line} |`)
        .join("\n");
      const codeBlock = (...lines: string[]) =>
        ["```", ...lines, "```"].join("\n");

      const result = markdownToSlackBlocks(table);

      expect(result).toEqual([
        section(codeBlock(header, "-".repeat(1001))),
        section(codeBlock(row, row)),
        section(codeBlock(row, row)),
        section(codeBlock(row, row)),
        section(codeBlock(row, row)),
        section(codeBlock(row)),
      ]);
    });

    test("keeps the blank lines of a code block it splits", () => {
      const firstLine = "a".repeat(1000);
      const secondLine = "b".repeat(1000);
      const thirdLine = "c".repeat(1500);
      const codeBlock = (...lines: string[]) =>
        ["```", ...lines, "```"].join("\n");

      const result = markdownToSlackBlocks(
        codeBlock(firstLine, "", secondLine, "", thirdLine),
      );

      expect(result).toEqual([
        section(codeBlock(firstLine, "", secondLine, "")),
        section(codeBlock(thirdLine)),
      ]);
    });

    test("drops the blank line where it splits a block", () => {
      const firstParagraph = "a".repeat(2000);
      const secondParagraph = `  ${"b".repeat(2000)}`;

      const result = markdownToSlackBlocks(
        `- ${firstParagraph}\n\n${secondParagraph}`,
      );

      expect(result).toEqual([
        section(`• ${firstParagraph}`),
        section(secondParagraph),
      ]);
    });

    test("resolves a link whose reference ends up in another section", () => {
      const paragraph = "a".repeat(2990);

      const result = markdownToSlackBlocks(
        `See [docs][ref]\n\n${paragraph}\n\n[ref]: https://example.com`,
      );

      expect(result).toEqual([
        section("See <https://example.com|docs>"),
        section(paragraph),
      ]);
    });

    test("keeps every section between 1 and 3,000 characters", () => {
      const markdown = [
        "# Title",
        Array(3).fill("a".repeat(1200)).join("\n"),
        ["```ts", "b".repeat(2000), "c".repeat(2000), "```"].join("\n"),
        "d".repeat(3500),
        "- one\n- two",
      ].join("\n\n");

      const result = markdownToSlackBlocks(markdown);

      const sectionLengths = result.flatMap((block) =>
        block.type === "section" ? [block.text.text.length] : [],
      );
      expect(sectionLengths).toEqual([2401, 1200, 2008, 2008, 3000, 500, 11]);
    });
  });
});

function section(text: string) {
  return { type: "section", text: { type: "mrkdwn", text } };
}

function header(text: string) {
  return { type: "header", text: { type: "plain_text", text } };
}

function divider() {
  return { type: "divider" };
}

function image(image_url: string, alt_text: string) {
  return { type: "image", image_url, alt_text };
}

function table(rows: (string | object)[][]) {
  return {
    type: "table",
    rows: rows.map((row) =>
      row.map((cell) =>
        typeof cell === "string" ? { type: "raw_text", text: cell } : cell,
      ),
    ),
  };
}

function richText(...elements: object[]) {
  return {
    type: "rich_text",
    elements: [{ type: "rich_text_section", elements }],
  };
}

function toMarkdownTable([header, ...body]: string[][]) {
  const toLine = (cells: string[]) => `| ${cells.join(" | ")} |`;
  const separator = header.map(() => "-");

  return [header, separator, ...body].map(toLine).join("\n");
}
