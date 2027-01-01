import { describe, expect, test } from "vitest";
import { markdownToSlack } from "./index.js";

describe("Markdown to Slack", () => {
  test("preserves plain text", () => {
    expect(markdownToSlack("Hello world!")).toBe("Hello world!");
  });

  test("converts characters that should be escaped", () => {
    const result = markdownToSlack("Hello & << World >>");
    expect(result).toBe("Hello &amp; &lt;&lt; World &gt;&gt;");
  });

  test.each([
    { markdown: "Tom &amp; Jerry", expected: "Tom &amp; Jerry" },
    { markdown: "1 &lt; 2", expected: "1 &lt; 2" },
    { markdown: "2 &gt; 1", expected: "2 &gt; 1" },
    { markdown: "say &quot;hi&quot;", expected: 'say "hi"' },
    { markdown: "write &amp;lt; for <", expected: "write &amp;lt; for &lt;" },
    { markdown: "&copy; 2026", expected: "© 2026" },
    { markdown: "a&nbsp;b", expected: "a\u00a0b" },
    { markdown: "it&#39;s &#x27;ok&#x27;", expected: "it's 'ok'" },
    { markdown: "&#38; &#60;b&#62;", expected: "&amp; &lt;b&gt;" },
    {
      markdown: "write &#38;copy; for ©",
      expected: "write &amp;copy; for ©",
    },
  ])(
    "keeps an entity written in the Markdown as a single character: $markdown",
    ({ markdown, expected }) => {
      const result = markdownToSlack(markdown);
      expect(result).toBe(expected);
    },
  );

  test.each([
    { markdown: "&foo;", expected: "&amp;foo;" },
    { markdown: "&copy 2026", expected: "&amp;copy 2026" },
    { markdown: "a & b", expected: "a &amp; b" },
  ])(
    "keeps as written what is not an entity: $markdown",
    ({ markdown, expected }) => {
      const result = markdownToSlack(markdown);
      expect(result).toBe(expected);
    },
  );

  test.each([
    {
      html: "a block tag",
      markdown: "<div>x</div>",
      expected: "&lt;div&gt;x&lt;/div&gt;",
    },
    {
      html: "an inline tag",
      markdown: "a <b>bold</b> c",
      expected: "a &lt;b&gt;bold&lt;/b&gt; c",
    },
    {
      html: "a comment",
      markdown: "<!-- <!channel> -->",
      expected: "&lt;!-- &lt;!channel&gt; --&gt;",
    },
    {
      html: "a tag around a mention",
      markdown: "<div><!channel></div>",
      expected: "&lt;div&gt;&lt;!channel&gt;&lt;/div&gt;",
    },
    {
      html: "an attribute holding a mention",
      markdown: "a <span title='<!here>'>x</span>",
      expected: "a &lt;span title='&lt;!here&gt;'&gt;x&lt;/span&gt;",
    },
    {
      html: "an attribute holding an entity",
      markdown: '<span title="a &amp; b">x</span>',
      expected: '&lt;span title="a &amp;amp; b"&gt;x&lt;/span&gt;',
    },
  ])(
    "shows $html as written, so that Slack doesn't interpret it",
    ({ markdown, expected }) => {
      const result = markdownToSlack(markdown);
      expect(result).toBe(expected);
    },
  );

  describe("Slack mentions written in the Markdown", () => {
    test.each([
      "<!channel>",
      "<!here>",
      "<!everyone>",
      "<!here|here>",
      "<@U012AB3CD>",
      "<@W012AB3CD>",
      "<@U012AB3CD|Ada L.>",
      "<#C123ABC456>",
      "<#C123ABC456|my_*team*>",
      "<!subteam^SAZ94GDB8>",
      "<!subteam^SAZ94GDB8|@support team>",
    ])("keeps %s, so that Slack notifies", (mention) => {
      const result = markdownToSlack(`Hey ${mention}, the build is **done**`);
      expect(result).toBe(`Hey ${mention}, the build is *done*`);
    });

    test.each([
      {
        place: "at the start of a line",
        markdown: "<!channel> the build is **done**",
        expected: "<!channel> the build is *done*",
      },
      {
        place: "alone in a paragraph",
        markdown: "Hello\n\n<!here>\n\nBye",
        expected: "Hello\n\n<!here>\n\nBye",
      },
      {
        place: "next to another one",
        markdown: "<!here><@U012AB3CD>",
        expected: "<!here><@U012AB3CD>",
      },
      {
        place: "next to characters to escape",
        markdown: "<!here> 1 < 2 & <b>",
        expected: "<!here> 1 &lt; 2 &amp; &lt;b&gt;",
      },
      {
        place: "in a heading",
        markdown: "# <!here> release",
        expected: "*<!here> release*",
      },
      {
        place: "in bold, italic and strikethrough",
        markdown: "**<!here>** _<@U012AB3CD>_ ~~<#C123ABC456>~~",
        expected: "*<!here>* _<@U012AB3CD>_ ~<#C123ABC456>~",
      },
      {
        place: "in the items of a list",
        markdown: "- <!channel> first\n- then <@U012AB3CD>",
        expected: "• <!channel> first\n• then <@U012AB3CD>",
      },
      {
        place: "in a quote",
        markdown: "> <!channel> hi",
        expected: "> <!channel> hi",
      },
    ])("keeps a mention $place", ({ markdown, expected }) => {
      const result = markdownToSlack(markdown);
      expect(result).toBe(expected);
    });

    test.each([
      {
        place: "inline code",
        markdown: "`<!channel>`",
        expected: "`&lt;!channel&gt;`",
      },
      {
        place: "a code block",
        markdown: "```\n<!channel>\n```",
        expected: "```\n&lt;!channel&gt;\n```",
      },
      {
        place: "a table",
        markdown: "| a |\n| - |\n| <!channel> |",
        expected: "```\na\n----------\n&lt;!channel&gt;\n```",
      },
      {
        place: "the text of a link",
        markdown: "[<!channel>](https://example.com)",
        expected: "<https://example.com|&lt;!channel&gt;>",
      },
      {
        place: "the alt of an image",
        markdown: "![<!channel>](https://example.com/a.png)",
        expected: "<https://example.com/a.png|&lt;!channel&gt;>",
      },
    ])(
      "shows a mention as written in $place, where it must not notify",
      ({ markdown, expected }) => {
        const result = markdownToSlack(markdown);
        expect(result).toBe(expected);
      },
    );

    test.each([
      {
        markdown: "<!channel onclick=alert(1)>",
        expected: "&lt;!channel onclick=alert(1)&gt;",
      },
      {
        markdown: "<!date^1392734382^{date}|today>",
        expected: "&lt;!date^1392734382^{date}|today&gt;",
      },
      { markdown: "<!Channel>", expected: "&lt;!Channel&gt;" },
      { markdown: "<!channels>", expected: "&lt;!channels&gt;" },
      { markdown: "< !here>", expected: "&lt; !here&gt;" },
      { markdown: "<!here|>", expected: "&lt;!here|&gt;" },
      { markdown: "<!here|a<b>", expected: "&lt;!here|a&lt;b&gt;" },
      { markdown: "<!here|a\nb>", expected: "&lt;!here|a\nb&gt;" },
      { markdown: "<@ U012AB3CD>", expected: "&lt;@ U012AB3CD&gt;" },
      { markdown: "<@u012ab3cd>", expected: "&lt;@u012ab3cd&gt;" },
      { markdown: "<@X012AB3CD>", expected: "&lt;@X012AB3CD&gt;" },
      { markdown: "<@U012AB3CD", expected: "&lt;@U012AB3CD" },
      { markdown: "<#c123abc456>", expected: "&lt;#c123abc456&gt;" },
      { markdown: "<#D123ABC456>", expected: "&lt;#D123ABC456&gt;" },
      {
        markdown: "<!subteam^U012AB3CD>",
        expected: "&lt;!subteam^U012AB3CD&gt;",
      },
      { markdown: "&lt;!channel&gt;", expected: "&lt;!channel&gt;" },
      { markdown: "&#60;!channel&#62;", expected: "&lt;!channel&gt;" },
      { markdown: "\\<!channel>", expected: "&lt;!channel&gt;" },
      { markdown: "@channel", expected: "@channel" },
      { markdown: "@here", expected: "@here" },
      { markdown: "@ada", expected: "@ada" },
    ])("doesn't turn $markdown into a mention", ({ markdown, expected }) => {
      const result = markdownToSlack(`a ${markdown} b`);
      expect(result).toBe(`a ${expected} b`);
    });
  });

  describe("converts bold to Slack syntax", () => {
    test("supports **", () => {
      const result = markdownToSlack("Hello **world**! How are **you**?");
      expect(result).toBe("Hello *world*! How are *you*?");
    });

    test("supports __", () => {
      const result = markdownToSlack("Hello __world__! How are __you__?");
      expect(result).toBe("Hello *world*! How are *you*?");
    });
  });

  describe("converts italic to Slack syntax", () => {
    test("supports *", () => {
      const result = markdownToSlack("Hello *world*! How are *you*?");
      expect(result).toBe("Hello _world_! How are _you_?");
    });

    test("supports _", () => {
      const result = markdownToSlack("Hello _world_! How are _you_?");
      expect(result).toBe("Hello _world_! How are _you_?");
    });
  });

  describe("converts strikethrough to Slack syntax", () => {
    test("supports ~~", () => {
      const result = markdownToSlack("Hello ~~world~~! How are ~~you~~?");
      expect(result).toBe("Hello ~world~! How are ~you~?");
    });

    test("supports <del>", () => {
      const result = markdownToSlack(
        "Hello <del>world</del>! How are <del>you</del>?",
      );
      expect(result).toBe("Hello ~world~! How are ~you~?");
    });

    test("supports <s>", () => {
      const result = markdownToSlack("Hello <s>world</s>! How are <s>you</s>?");
      expect(result).toBe("Hello ~world~! How are ~you~?");
    });

    test("supports <strike>", () => {
      const result = markdownToSlack(
        "Hello <strike>world</strike>! How are <strike>you</strike>?",
      );
      expect(result).toBe("Hello ~world~! How are ~you~?");
    });
  });

  describe("converts links to Slack syntax", () => {
    test("supports regular links", () => {
      const result = markdownToSlack("<http://www.example.com>");
      expect(result).toBe("<http://www.example.com>");
    });

    test("supports regular mailto links", () => {
      const result = markdownToSlack("<fake@example.com>");
      expect(result).toBe("<mailto:fake@example.com>");
    });

    test("supports links with text", () => {
      const result = markdownToSlack(
        "[This message is a link](http://www.example.com)",
      );
      expect(result).toBe("<http://www.example.com|This message is a link>");
    });

    test("supports links with reference", () => {
      const result = markdownToSlack(`The link to my [Hobbit Hole][1]

[1]: http://www.example.com`);
      expect(result).toBe(
        "The link to my <http://www.example.com|Hobbit Hole>",
      );
    });

    test("omits the title text", () => {
      const result = markdownToSlack(
        '[This message is a link](http://www.example.com "This is an example")',
      );
      expect(result).toBe("<http://www.example.com|This message is a link>");
    });

    test.each([
      {
        url: "a link",
        markdown: "[a](https://x.io/?a=1&b=2)",
        expected: "<https://x.io/?a=1&amp;b=2|a>",
      },
      {
        url: "a link written with the entity",
        markdown: "[a](https://x.io/?a=1&amp;b=2)",
        expected: "<https://x.io/?a=1&amp;b=2|a>",
      },
      {
        url: "a link written with the numeric entity",
        markdown: "[a](https://x.io/?a=1&#38;b=2)",
        expected: "<https://x.io/?a=1&amp;b=2|a>",
      },
      {
        url: "an autolink",
        markdown: "<https://x.io/?a=1&b=2>",
        expected: "<https://x.io/?a=1&amp;b=2>",
      },
      {
        url: "an image",
        markdown: "![a](https://x.io/a.png?a=1&b=2)",
        expected: "<https://x.io/a.png?a=1&amp;b=2|a>",
      },
    ])("escapes the & in the URL of $url", ({ markdown, expected }) => {
      const result = markdownToSlack(markdown);
      expect(result).toBe(expected);
    });

    test.each([
      { markdown: "[text]()", expected: "text" },
      { markdown: "![alt]()", expected: "alt" },
      { markdown: "[]()", expected: "" },
      { markdown: "![]()", expected: "" },
    ])(
      "keeps only the text of $markdown, which has no URL",
      ({ markdown, expected }) => {
        const result = markdownToSlack(markdown);
        expect(result).toBe(expected);
      },
    );

    test.each([
      { markdown: "[x](!channel)", expected: "x" },
      { markdown: "[x](@U123)", expected: "x" },
      { markdown: "[x](#C123)", expected: "x" },
      { markdown: "[x](&#33;channel)", expected: "x" },
      { markdown: "![x](!channel)", expected: "x" },
    ])(
      "keeps only the text of $markdown, whose URL Slack would read as a mention",
      ({ markdown, expected }) => {
        const result = markdownToSlack(markdown);
        expect(result).toBe(expected);
      },
    );
  });

  describe("converts paragraphs to Slack syntax", () => {
    test("preserves newlines", () => {
      const result = markdownToSlack(`Hello world!

How are you?`);
      expect(result).toBe(`Hello world!

How are you?`);
    });

    test("preserves leading newlines", () => {
      const result = markdownToSlack(`

Hello world!`);
      expect(result).toBe(`

Hello world!`);
    });

    test("remove trailing newlines", () => {
      const result = markdownToSlack(`Hello world!


`);
      expect(result).toBe(`Hello world!`);
    });

    test.each([
      {
        block: "blockquote",
        markdown: "Hello world!\n> How are you?",
        expected: "Hello world!\n> How are you?",
      },
      {
        block: "code block",
        markdown: "Hello world!\n```\nHow are you?\n```",
        expected: "Hello world!\n```\nHow are you?\n```",
      },
      {
        block: "horizontal rule",
        markdown: "Hello world!\n***",
        expected: "Hello world!\n***",
      },
      {
        block: "list",
        markdown: "Hello world!\n- How are you?",
        expected: "Hello world!\n• How are you?",
      },
    ])(
      "keeps a $block on its own line when it directly follows a paragraph",
      ({ markdown, expected }) => {
        const result = markdownToSlack(markdown);
        expect(result).toBe(expected);
      },
    );
  });

  describe("converts line-breaks to Slack syntax", () => {
    test("supports \\n", () => {
      const result = markdownToSlack("Hello\nworld!");
      expect(result).toBe("Hello\nworld!");
    });

    test("supports <br>", () => {
      const result = markdownToSlack("Hello<br>world!");
      expect(result).toBe("Hello\nworld!");
    });

    test("supports <br />", () => {
      const result = markdownToSlack("Hello<br />world<br />!");
      expect(result).toBe("Hello\nworld\n!");
    });

    test.each(["<br>", "<br/>", "<br />"])(
      "drops the spaces around a %s",
      (lineBreak) => {
        const result = markdownToSlack(`Hello ${lineBreak} world!`);
        expect(result).toBe("Hello\nworld!");
      },
    );

    test("keeps a hard line-break", () => {
      const result = markdownToSlack("Hello  \nworld!");
      expect(result).toBe("Hello\nworld!");
    });

    // Slack doesn't continue formatting on the next line.
    test.each([
      {
        formatting: "bold",
        markdown: "**one  \ntwo**",
        expected: "*one*\n*two*",
      },
      {
        formatting: "italic",
        markdown: "_one  \ntwo_",
        expected: "_one_\n_two_",
      },
      {
        formatting: "strikethrough",
        markdown: "~~one  \ntwo~~",
        expected: "~one~\n~two~",
      },
      {
        formatting: "bold around an italic",
        markdown: "**a _one  \ntwo_ b**",
        expected: "*a _one_*\n*_two_ b*",
      },
      {
        formatting: "heading with a <br>",
        markdown: "# one<br>two",
        expected: "*one*\n*two*",
      },
      {
        formatting: "bold with a <br>",
        markdown: "**one<br>two**",
        expected: "*one*\n*two*",
      },
      {
        formatting: "bold with spaces around a <br>",
        markdown: "**one <br> two**",
        expected: "*one*\n*two*",
      },
    ])(
      "marks each line of a $formatting split by a line-break",
      ({ markdown, expected }) => {
        const result = markdownToSlack(markdown);
        expect(result).toBe(expected);
      },
    );

    test("replaces a hard line-break with a space in a link text", () => {
      const result = markdownToSlack("[one  \ntwo](https://example.com)");
      expect(result).toBe("<https://example.com|one two>");
    });

    test("replaces a <br> and the spaces around it with a space in a link text", () => {
      const result = markdownToSlack("[one <br> two](https://example.com)");
      expect(result).toBe("<https://example.com|one two>");
    });
  });

  describe("converts blockquotes to Slack syntax", () => {
    test("preserves >", () => {
      const result = markdownToSlack("> Hello world!");
      expect(result).toBe("> Hello world!");
    });

    test("supports multi-lines quotes", () => {
      const result = markdownToSlack(`> Hello world!
>
> How are you?`);
      expect(result).toBe(`> Hello world!
>
> How are you?`);
    });

    test("keeps every line of a paragraph in the quote", () => {
      const result = markdownToSlack(`> one
> two`);
      expect(result).toBe(`> one
> two`);
    });

    test("keeps every line of a list in the quote, with its indentation", () => {
      const result = markdownToSlack(`> - a
>   - b
> - c`);
      expect(result).toBe(`> • a
>   • b
> • c`);
    });

    test("leaves the lines of a code block unmarked, which Slack would display", () => {
      const result = markdownToSlack(`> \`\`\`
> first
> \`\`\`
> between
> \`\`\`
> second
> \`\`\``);
      expect(result).toBe(`> \`\`\`
first
\`\`\`
> between
> \`\`\`
second
\`\`\``);
    });

    test("supports nested blockquotes", () => {
      const result = markdownToSlack(`> Hello world!
> > How are you?`);
      expect(result).toBe(`> Hello world!
> > How are you?`);
    });

    test("leaves the lines of a code block unmarked in a nested blockquote", () => {
      const result = markdownToSlack(`> > \`\`\`
> > code
> > \`\`\``);
      expect(result).toBe(`> > \`\`\`
code
\`\`\``);
    });

    test("supports blockquotes with other elements", () => {
      const result = markdownToSlack(`> Hello **world**!`);
      expect(result).toBe(`> Hello *world*!`);
    });

    test("keeps a block on its own line when it directly follows a blockquote", () => {
      const result = markdownToSlack(`> Hello world!
# How are you?`);
      expect(result).toBe(`> Hello world!
*How are you?*`);
    });
  });

  describe("converts code to Slack syntax", () => {
    test("supports ```", () => {
      const result = markdownToSlack(`\`\`\`
const some = "code";
console.log(some);
\`\`\``);
      expect(result).toBe(`\`\`\`
const some = "code";
console.log(some);
\`\`\``);
    });

    test("drops the language of a code block, which Slack displays as code", () => {
      const result = markdownToSlack(`\`\`\`js
const some = "code";
console.log(some);
\`\`\``);
      expect(result).toBe(`\`\`\`
const some = "code";
console.log(some);
\`\`\``);
    });

    test("supports inline code with `", () => {
      const result = markdownToSlack(
        "This is a sentence with some `inline *code*` in it",
      );
      expect(result).toBe("This is a sentence with some `inline *code*` in it");
    });

    test.each([
      { where: "alone", markdown: "`x\ny`", expected: "`x y`" },
      { where: "in bold", markdown: "**a `x\ny` b**", expected: "*a `x y` b*" },
      {
        where: "in a quote",
        markdown: "> a `x\n> y` b",
        expected: "> a `x y` b",
      },
    ])(
      "keeps inline code written over two lines on one line, $where",
      ({ markdown, expected }) => {
        const result = markdownToSlack(markdown);
        expect(result).toBe(expected);
      },
    );

    test.each([
      {
        code: "inline code",
        markdown: "`&amp; <a>`",
        expected: "`&amp;amp; &lt;a&gt;`",
      },
      {
        code: "a code block",
        markdown: "```\n&amp; <a>\n```",
        expected: "```\n&amp;amp; &lt;a&gt;\n```",
      },
    ])(
      "escapes the characters Slack interprets in $code, an entity included",
      ({ markdown, expected }) => {
        const result = markdownToSlack(markdown);
        expect(result).toBe(expected);
      },
    );

    test("supports 4-space indentation", () => {
      const result = markdownToSlack(`Here is some code:

    const some = "code";
    console.log(some);
`);
      expect(result).toBe(`Here is some code:

\`\`\`
const some = "code";
console.log(some);
\`\`\``);
    });

    test("keeps a blank line between indented code and the next paragraph", () => {
      const result = markdownToSlack(`    const some = "code";

Done.`);
      expect(result).toBe(`\`\`\`
const some = "code";
\`\`\`

Done.`);
    });

    test("keeps a block on its own line when it directly follows a code block", () => {
      const result = markdownToSlack(`\`\`\`
const some = "code";
\`\`\`
Done.`);
      expect(result).toBe(`\`\`\`
const some = "code";
\`\`\`
Done.`);
    });
  });

  describe("converts tables to code blocks", () => {
    test("aligns columns on their longest cell", () => {
      const result = markdownToSlack(`| Name | Age |
|------|-----|
| Alice | 30 |
| Bob | 4 |`);
      expect(result).toBe(`\`\`\`
Name  | Age
------|----
Alice | 30
Bob   | 4
\`\`\``);
    });

    test("honors column alignment", () => {
      const result = markdownToSlack(`| Left | Right | Center |
|:-----|------:|:------:|
| a | b | c |
| aa | bb | ccc |`);
      expect(result).toBe(`\`\`\`
Left | Right | Center
-----|-------|-------
a    |     b |   c
aa   |    bb |  ccc
\`\`\``);
    });

    test("renders formatted cells as plain text", () => {
      const result = markdownToSlack(`| Syntax | Value |
|--------|-------|
| Bold | **bold** |
| Italic | _italic_ |
| Strikethrough | ~~struck~~ |
| Code | \`code\` |
| Nested | **_both_** |
| Link | [Example](https://example.com) |
| Bare link | https://example.com |
| Image | ![The alt text](https://example.com/image.png) |`);
      expect(result).toBe(`\`\`\`
Syntax        | Value
--------------|------------------------------
Bold          | bold
Italic        | italic
Strikethrough | struck
Code          | code
Nested        | both
Link          | Example (https://example.com)
Bare link     | https://example.com
Image         | The alt text
\`\`\``);
    });

    test("escapes characters without counting the escape in column widths", () => {
      const result = markdownToSlack(`| Operator | Meaning |
|----------|---------|
| a && b | and |
| a < b | less |
| a > b | more |`);
      expect(result).toBe(`\`\`\`
Operator | Meaning
---------|--------
a &amp;&amp; b   | and
a &lt; b    | less
a &gt; b    | more
\`\`\``);
    });

    test("breaks a code fence written in a cell, which would close the code block", () => {
      const result = markdownToSlack(`| Fence |
|-------|
| \`\` \`\`\` \`\` |`);
      expect(result).toBe(`\`\`\`
Fence
-----
\`\`\u200b\`
\`\`\``);
    });

    test("counts an entity written in a cell as a single character, but not in code", () => {
      const result = markdownToSlack(`| Written | Shown |
|---------|-------|
| A &amp; B | A & B |
| \`&amp;\` | &amp; |`);
      expect(result).toBe(`\`\`\`
Written | Shown
--------|------
A &amp; B   | A &amp; B
&amp;amp;   | &amp;
\`\`\``);
    });

    test("shows once the URL of a cell written with an entity", () => {
      const result = markdownToSlack(`| Link |
|------|
| <https://x.io/?a=1&amp;b=2> |`);
      expect(result).toBe(`\`\`\`
Link
---------------------
https://x.io/?a=1&amp;b=2
\`\`\``);
    });

    test("shows only the text of a link without URL in a cell", () => {
      const result = markdownToSlack(`| Link |
|------|
| [docs]() |`);
      expect(result).toBe(`\`\`\`
Link
----
docs
\`\`\``);
    });

    test("replaces a <br> with a space in a cell, for a row is a single line", () => {
      const result = markdownToSlack(`| Steps |
|-------|
| one<br>two |`);
      expect(result).toBe(`\`\`\`
Steps
-------
one two
\`\`\``);
    });

    test("keeps one blank line around a table between paragraphs", () => {
      const result = markdownToSlack(`Before

| A | B |
|---|---|
| 1 | 2 |

After`);
      expect(result).toBe(`Before

\`\`\`
A | B
--|--
1 | 2
\`\`\`

After`);
    });

    test("closes the code block before a heading that directly follows", () => {
      const result = markdownToSlack(`| A | B |
|---|---|
| 1 | 2 |
# After`);
      expect(result).toBe(`\`\`\`
A | B
--|--
1 | 2
\`\`\`
*After*`);
    });

    test("keeps columns aligned with empty cells and uneven rows", () => {
      const result = markdownToSlack(`| One | Two | Three |
|-----|-----|-------|
| a | | c |
| | b | |
| short |
| x | y | z | extra |`);
      expect(result).toBe(`\`\`\`
One   | Two | Three
------|-----|------
a     |     | c
      | b   |
short |     |
x     | y   | z
\`\`\``);
    });
  });

  describe("converts list to Slack syntax", () => {
    test("supports *", () => {
      const result = markdownToSlack(`* Hello world!
* How are you?`);
      expect(result).toBe(`• Hello world!
• How are you?`);
    });

    test("converts inline formatting inside unordered list items", () => {
      const result =
        markdownToSlack(`- **Bold item**: Description [link](http://example.com)
- Another *italic* item`);
      expect(result).toBe(`• *Bold item*: Description <http://example.com|link>
• Another _italic_ item`);
    });

    test("converts inline formatting inside ordered list items", () => {
      const result =
        markdownToSlack(`1. **First item**: With a [link](http://example.com)
2. **Second item**: More ~~strikethrough~~ text`);
      expect(result).toBe(`1. *First item*: With a <http://example.com|link>
2. *Second item*: More ~strikethrough~ text`);
    });

    test("supports +", () => {
      const result = markdownToSlack(`+ Hello world!
+ How are you?`);
      expect(result).toBe(`• Hello world!
• How are you?`);
    });

    test("renders the items of an unordered list with a bullet", () => {
      const result = markdownToSlack(`- Hello world!
- How are you?`);
      expect(result).toBe(`• Hello world!
• How are you?`);
    });

    test.each([
      { dash: "in a text", markdown: "a - b", expected: "a - b" },
      { dash: "that is escaped", markdown: "\\- a", expected: "- a" },
      { dash: "in inline code", markdown: "`- a`", expected: "`- a`" },
      {
        dash: "in a code block",
        markdown: "```\n- a\n```",
        expected: "```\n- a\n```",
      },
    ])(
      "keeps a dash $dash, which is not the marker of an item",
      ({ markdown, expected }) => {
        const result = markdownToSlack(markdown);
        expect(result).toBe(expected);
      },
    );

    test("supports nested, unordered lists", () => {
      const result = markdownToSlack(`- First item
- Second item
    - Indented item
    - Indented item
- Third item`);
      expect(result).toBe(`• First item
• Second item
  • Indented item
  • Indented item
• Third item`);
    });

    test("supports 1.", () => {
      const result = markdownToSlack(`1. Hello world!
2. How are you?`);
      expect(result).toBe(`1. Hello world!
2. How are you?`);
    });

    test("supports 1. with custom start", () => {
      const result = markdownToSlack(`10. Hello world!
11. How are you?`);
      expect(result).toBe(`10. Hello world!
11. How are you?`);
    });

    test("supports nested, ordered list", () => {
      const result = markdownToSlack(`1. First item
2. Second item
    1. Indented item
    2. Indented item
3. Third item`);
      expect(result).toBe(`1. First item
2. Second item
   1. Indented item
   2. Indented item
3. Third item`);
    });

    test("supports nested, unordered list indented with 2 spaces", () => {
      const result = markdownToSlack(`- a
  - b
- c`);
      expect(result).toBe(`• a
  • b
• c`);
    });

    test("supports nested, ordered list indented with 3 spaces", () => {
      const result = markdownToSlack(`1. a
   1. b
2. c`);
      expect(result).toBe(`1. a
   1. b
2. c`);
    });

    test("supports deeply nested lists", () => {
      const result = markdownToSlack(`- a
  - b
    - c
- d`);
      expect(result).toBe(`• a
  • b
    • c
• d`);
    });

    test("supports nested list separated by a blank line", () => {
      const result = markdownToSlack(`- a

  - b
- c`);
      expect(result).toBe(`• a
  • b
• c`);
    });

    test("supports nested checkboxes indented with 2 spaces", () => {
      const result = markdownToSlack(`- [ ] task
  - [x] subtask`);
      expect(result).toBe(`☐ task
  ☒ subtask`);
    });

    test("converts checkboxes to an equivalent emoji", () => {
      const result = markdownToSlack(`- [x] #739
- [ ] https://github.com/octo-org/octo-repo/issues/740
- [ ] Add delight to the experience when all tasks are complete :tada:`);
      expect(result).toBe(`☒ #739
☐ <https://github.com/octo-org/octo-repo/issues/740>
☐ Add delight to the experience when all tasks are complete :tada:`);
    });

    test.each([
      {
        item: "an item",
        markdown: "- item one\n  item two\n- b",
        expected: "• item one\n  item two\n• b",
      },
      {
        item: "a nested item",
        markdown: "- a\n  - item one\n    item two\n- b",
        expected: "• a\n  • item one\n    item two\n• b",
      },
      {
        item: "an ordered item",
        markdown: "1. item one\n   item two\n2. b",
        expected: "1. item one\n   item two\n2. b",
      },
      {
        item: "an ordered item with a wider number",
        markdown: "10. item one\n    item two\n11. b",
        expected: "10. item one\n    item two\n11. b",
      },
    ])(
      "aligns the continuation line of $item under its text",
      ({ markdown, expected }) => {
        const result = markdownToSlack(markdown);
        expect(result).toBe(expected);
      },
    );

    test.each([
      {
        item: "an item",
        markdown: "- item one  \n  item two",
        expected: "• item one\n  item two",
      },
      {
        item: "an ordered item",
        markdown: "1. item one  \n   item two",
        expected: "1. item one\n   item two",
      },
      {
        item: "the bold text of an item",
        markdown: "- **one  \n  two**",
        expected: "• *one*\n  *two*",
      },
    ])(
      "aligns the line after a hard line-break in $item under its text",
      ({ markdown, expected }) => {
        const result = markdownToSlack(markdown);
        expect(result).toBe(expected);
      },
    );

    test.each([
      { list: "a list", markdown: "- - a", expected: "• • a" },
      {
        list: "a list in an ordered item",
        markdown: "1. - a",
        expected: "1. • a",
      },
      { list: "an ordered list", markdown: "- 1. a", expected: "• 1. a" },
      { list: "lists", markdown: "- - - a", expected: "• • • a" },
      {
        list: "a list of 2 items, aligned,",
        markdown: "- - a\n  - b\n- c",
        expected: "• • a\n  • b\n• c",
      },
      {
        list: "a list of 2 items, aligned in an ordered item,",
        markdown: "1. - a\n   - b\n2. c",
        expected: "1. • a\n   • b\n2. c",
      },
    ])(
      "starts $list nested at the start of an item on the marker line",
      ({ markdown, expected }) => {
        const result = markdownToSlack(markdown);
        expect(result).toBe(expected);
      },
    );

    test("indents the second paragraph of an item", () => {
      const result = markdownToSlack(`- a

  b
- c`);
      expect(result).toBe(`• a

  b
• c`);
    });

    test("puts a code block of an item on its own line, not indented", () => {
      const result = markdownToSlack(`- a
  \`\`\`
  code
  \`\`\`
- b`);
      expect(result).toBe(`• a
\`\`\`
code
\`\`\`
• b`);
    });

    test("indents the second paragraph of an ordered item", () => {
      const result = markdownToSlack(`1. a

   b
2. c`);
      expect(result).toBe(`1. a

   b
2. c`);
    });

    test.each([
      {
        block: "a nested list",
        markdown: "10. a\n    - b\n      - c\n11. d",
        expected: "10. a\n    • b\n      • c\n11. d",
      },
      {
        block: "a second paragraph",
        markdown: "10. a\n\n    b\n    c\n11. d",
        expected: "10. a\n\n    b\n    c\n11. d",
      },
      {
        block: "a paragraph after a code block, which is not indented,",
        markdown: "10. a\n    ```\n    code\n    ```\n    b\n11. c",
        expected: "10. a\n```\ncode\n```\n    b\n11. c",
      },
    ])(
      "aligns $block under the text of an ordered item with a wider number",
      ({ markdown, expected }) => {
        const result = markdownToSlack(markdown);
        expect(result).toBe(expected);
      },
    );

    test("indents every line of the second paragraph of an item", () => {
      const result = markdownToSlack(`- a

  b
  c
- d`);
      expect(result).toBe(`• a

  b
  c
• d`);
    });

    test("converts inline formatting in the second paragraph of an item", () => {
      const result = markdownToSlack(`- a

  **b** [link](http://example.com)
- c`);
      expect(result).toBe(`• a

  *b* <http://example.com|link>
• c`);
    });

    test("indents the second paragraph of a nested item", () => {
      const result = markdownToSlack(`- a
  - b

    c
- d`);
      expect(result).toBe(`• a
  • b

    c
• d`);
    });

    test("does not indent a code block of a nested item", () => {
      const result = markdownToSlack(`- a
  - b
    \`\`\`
    code
    \`\`\`
- c`);
      expect(result).toBe(`• a
  • b
\`\`\`
code
\`\`\`
• c`);
    });

    test("puts a blockquote of an item on its own line", () => {
      const result = markdownToSlack(`- a
  > quote
- b`);
      expect(result).toBe(`• a
> quote
• b`);
    });

    test("puts a heading of an item on its own line", () => {
      const result = markdownToSlack(`- a
  # Title
- b`);
      expect(result).toBe(`• a
*Title*
• b`);
    });

    test("doesn't add a blank line between a paragraph of an item and the block that directly follows", () => {
      const result = markdownToSlack(`- a

  paragraph
  - nested
- b`);
      expect(result).toBe(`• a

  paragraph
  • nested
• b`);
    });

    test.each([
      {
        block: "nested list",
        markdown: "- a\n  - nested\n  1. other\n- b",
        expected: "• a\n  • nested\n  1. other\n• b",
      },
      {
        block: "code block",
        markdown: "- a\n  ```\n  code\n  ```\n  paragraph\n- b",
        expected: "• a\n```\ncode\n```\n  paragraph\n• b",
      },
    ])(
      "doesn't add a blank line between a $block of an item and the block that directly follows",
      ({ markdown, expected }) => {
        const result = markdownToSlack(markdown);
        expect(result).toBe(expected);
      },
    );

    test("keeps a single blank line after a heading of an item", () => {
      const result = markdownToSlack(`- a
  # Title
  paragraph
- b`);
      expect(result).toBe(`• a
*Title*

  paragraph
• b`);
    });

    test("puts a horizontal rule of an item on its own line", () => {
      const result = markdownToSlack(`- a
  ***
- b`);
      expect(result).toBe(`• a
***
• b`);
    });

    test("puts a table of an item on its own lines", () => {
      const result = markdownToSlack(`- a

  | x | y |
  |---|---|
  | 1 | 2 |
- b`);
      expect(result).toBe(`• a

\`\`\`
x | y
--|--
1 | 2
\`\`\`
• b`);
    });

    test("converts a <br> on its own line in an item to a single blank line", () => {
      const result = markdownToSlack(`- a
  <br>
- b`);
      expect(result).toBe(`• a

• b`);
    });

    test("converts a <br> between two lines of an item to a single blank line", () => {
      const result = markdownToSlack(`- a
  <br>
  b`);
      expect(result).toBe(`• a

  b`);
    });

    test.each([
      {
        item: "an item",
        markdown: "- <div>x</div>\n  - a\n- b",
        expected: "• &lt;div&gt;x&lt;/div&gt;\n  - a\n• b",
      },
      {
        item: "a nested item",
        markdown: "- a\n  - <div>x</div>\n    - b\n- c",
        expected: "• a\n  • &lt;div&gt;x&lt;/div&gt;\n    - b\n• c",
      },
      {
        item: "an ordered item",
        markdown: "1. <div>x</div>\n   - a\n2. b",
        expected: "1. &lt;div&gt;x&lt;/div&gt;\n   - a\n2. b",
      },
    ])(
      "keeps the lines of an HTML block inside $item",
      ({ markdown, expected }) => {
        const result = markdownToSlack(markdown);
        expect(result).toBe(expected);
      },
    );

    test.each([
      {
        position: "after the text of the item",
        markdown: "- a\n  <div>x</div>\n- b",
        expected: "• a\n  &lt;div&gt;x&lt;/div&gt;\n• b",
      },
      {
        position: "after a blank line",
        markdown: "- a\n\n  <div>x</div>\n- b",
        expected: "• a\n\n  &lt;div&gt;x&lt;/div&gt;\n• b",
      },
      {
        position: "before a nested list",
        markdown: "- <!-- c -->\n  - a",
        expected: "• &lt;!-- c --&gt;\n  • a",
      },
    ])(
      "puts an HTML block on its own line under the item when it is $position",
      ({ markdown, expected }) => {
        const result = markdownToSlack(markdown);
        expect(result).toBe(expected);
      },
    );

    test("keeps a block on its own line when it directly follows a list", () => {
      const result = markdownToSlack(`- a
# Hello world!`);
      expect(result).toBe(`• a
*Hello world!*`);
    });
  });

  describe("preserves horizontal rules to Slack syntax", () => {
    test("preserves ---", () => {
      const result = markdownToSlack(`Hello world!

---

How are you?
`);
      expect(result).toBe(`Hello world!

---

How are you?`);
    });

    test("preserves ***", () => {
      const result = markdownToSlack(`Hello world!

***

How are you?
`);
      expect(result).toBe(`Hello world!

***

How are you?`);
    });

    test("preserves ___", () => {
      const result = markdownToSlack(`Hello world!

_________________

How are you?
`);
      expect(result).toBe(`Hello world!

_________________

How are you?`);
    });
  });

  describe("converts images to links", () => {
    test("links to the image, labelled with its alt text", () => {
      const result = markdownToSlack(
        "My image: ![alt text](https://github.com/logo.png 'optional title')",
      );
      expect(result).toBe("My image: <https://github.com/logo.png|alt text>");
    });

    test("links to the image URL alone when there is no alt text", () => {
      const result = markdownToSlack(
        "My image: ![](https://github.com/logo.png)",
      );
      expect(result).toBe("My image: <https://github.com/logo.png>");
    });

    test("escapes &, < and > in the alt text", () => {
      const result = markdownToSlack(
        "My image: ![Tom & Jerry <3 > all](https://github.com/logo.png)",
      );
      expect(result).toBe(
        "My image: <https://github.com/logo.png|Tom &amp; Jerry &lt;3 &gt; all>",
      );
    });

    test("converts reference-style images", () => {
      const result = markdownToSlack(`My image: ![alt text][logo]

[logo]: https://github.com/logo.png 'optional title'`);
      expect(result).toBe("My image: <https://github.com/logo.png|alt text>");
    });

    test("labels a link with the alt text of the image it wraps", () => {
      const result = markdownToSlack(
        `My image: [![An old rock](/assets/images/shiprock.jpg "Shiprock, New Mexico")](https://www.flickr.com/photos/beaurogers/3183)`,
      );
      expect(result).toBe(
        "My image: <https://www.flickr.com/photos/beaurogers/3183|An old rock>",
      );
    });

    test("keeps the formatting around an image wrapped in a link", () => {
      const result = markdownToSlack(
        "My image: [*![alt text](https://github.com/logo.png)*](https://github.com)",
      );
      expect(result).toBe("My image: <https://github.com|_alt text_>");
    });

    test("keeps only the text of a link in the alt text", () => {
      const result = markdownToSlack(
        "My image: ![the [GitHub](https://github.com) logo](https://github.com/logo.png)",
      );
      expect(result).toBe(
        "My image: <https://github.com/logo.png|the GitHub logo>",
      );
    });

    test("keeps only the link when the image it wraps has no alt text", () => {
      const result = markdownToSlack(
        "My image: [![](/assets/images/shiprock.jpg)](https://www.flickr.com/photos/beaurogers/3183)",
      );
      expect(result).toBe(
        "My image: <https://www.flickr.com/photos/beaurogers/3183>",
      );
    });
  });

  describe("converts headings to bold", () => {
    test("converts # to bold", () => {
      const result = markdownToSlack("# Hello world!");
      expect(result).toBe("*Hello world!*");
    });

    test("converts === underline to bold", () => {
      const result = markdownToSlack(`
Hello world!
=====

How are you?`);
      expect(result).toBe(`
*Hello world!*

How are you?`);
    });

    test("converts ## to bold", () => {
      const result = markdownToSlack(`## Hello world!

How are you?`);
      expect(result).toBe(`*Hello world!*

How are you?`);
    });

    test("separates a heading from text on the next line", () => {
      const result = markdownToSlack(`## Hello world!
How are you?`);
      expect(result).toBe(`*Hello world!*

How are you?`);
    });

    test("keeps a heading on its own line when it directly follows a paragraph", () => {
      const result = markdownToSlack(`How are you?
# Hello world!`);
      expect(result).toBe(`How are you?
*Hello world!*`);
    });

    test("converts --- underline to bold", () => {
      const result = markdownToSlack(`
Hello world!
------

How are you?`);
      expect(result).toBe(`
*Hello world!*

How are you?`);
    });

    test("converts ### to bold", () => {
      const result = markdownToSlack("### Hello world!");
      expect(result).toBe("*Hello world!*");
    });

    test("converts #### to bold", () => {
      const result = markdownToSlack("#### Hello world!");
      expect(result).toBe("*Hello world!*");
    });

    test("converts ##### to bold", () => {
      const result = markdownToSlack("##### Hello world!");
      expect(result).toBe("*Hello world!*");
    });

    test("converts ###### to bold", () => {
      const result = markdownToSlack("###### Hello world!");
      expect(result).toBe("*Hello world!*");
    });

    test("doesn't nest bold inside a heading", () => {
      const result = markdownToSlack("# Hello **world**");
      expect(result).toBe("*Hello world*");
    });

    test("doesn't nest bold inside italic inside a heading", () => {
      const result = markdownToSlack("# _Hello **big** world_");
      expect(result).toBe("*_Hello big world_*");
    });

    test("converts italic inside a heading", () => {
      const result = markdownToSlack("# Hello _world_");
      expect(result).toBe("*Hello _world_*");
    });

    test("converts strikethrough inside a heading", () => {
      const result = markdownToSlack("# Hello ~~world~~");
      expect(result).toBe("*Hello ~world~*");
    });

    test("converts links inside a heading", () => {
      const result = markdownToSlack("# See [docs](https://example.com)");
      expect(result).toBe("*See <https://example.com|docs>*");
    });

    test("preserves inline code inside a heading", () => {
      const result = markdownToSlack("# Run `npm install` first");
      expect(result).toBe("*Run `npm install` first*");
    });

    test("escapes characters inside a heading", () => {
      const result = markdownToSlack("# Hello & << World >>");
      expect(result).toBe("*Hello &amp; &lt;&lt; World &gt;&gt;*");
    });

    test("converts images inside a heading", () => {
      const result = markdownToSlack(
        "# Logo ![alt text](https://github.com/logo.png)",
      );
      expect(result).toBe("*Logo <https://github.com/logo.png|alt text>*");
    });

    test("renders an empty heading as an empty string", () => {
      const result = markdownToSlack("#");
      expect(result).toBe("");
    });
  });

  describe("supports mixed scenarios", () => {
    test("supports a mix of bold & italic", () => {
      const result = markdownToSlack(
        "This is really ***very*** important text.",
      );
      expect(result).toBe("This is really _*very*_ important text.");
    });

    test("supports formatted links", () => {
      const result = markdownToSlack(
        "I love the **[Example Site](https://example.com)**.",
      );
      expect(result).toBe("I love the *<https://example.com|Example Site>*.");
    });
  });
});
