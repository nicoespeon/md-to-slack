import { decodeHTMLStrict } from "entities/decode";
import {
  marked,
  MarkedExtension,
  Parser,
  RendererExtension,
  TextRenderer,
  Token,
  TokenizerExtension,
  Tokens,
} from "marked";

/**
 * Docs: https://marked.js.org/using_pro#renderer
 * HTML implementation example: https://github.com/markedjs/marked/blob/aa7a8a2b8944c00b2de8f4093a90a9990a2d6391/src/Renderer.ts#L14
 */
const renderer = {
  // #region Block-level renderers

  space(token) {
    return token.raw;
  },

  code(token) {
    const text = escapeMrkdwn(token.text.replace(/\n$/, ""));
    // No language on the fence: Slack displays it as a line of code.
    const codeBlock = `\`\`\`\n${text}\n\`\`\``;
    return endLineIfDirectlyFollowed(token, codeBlock);
  },

  blockquote(token) {
    const content = token.tokens
      .map((t) => this.parser.parse([t]).trimEnd())
      .join("\n");
    return endLineIfDirectlyFollowed(token, quoteEveryLine(content));
  },

  html(token) {
    const html = token.text
      .replace(/<br\s*\/{0,1}>/g, "\n")
      .replace(/<\/{0,1}del>/g, "~")
      .replace(/<\/{0,1}s>/g, "~")
      .replace(/<\/{0,1}strike>/g, "~");
    // Slack would read a tag as a link or a mention.
    return escapeMrkdwn(html);
  },

  heading(token) {
    // Since marked 18, a blank line after a heading is its own space token.
    const isFollowedByBlankLine = !token.raw.endsWith("\n");
    const text = this.parser.parseInline(unwrapBold(token.tokens));
    const boldText = markEachLine(text, "*");
    return isFollowedByBlankLine ? boldText : `${boldText}\n\n`;
  },

  hr(token) {
    return token.raw;
  },

  list(token) {
    // The item separates its own blocks, so a block must not end its own line.
    // Except a lone <br>, which is nothing but its line break.
    const parseBlock = (block: Token) =>
      this.parser.parse([block]).replace(/(?<=[^])\n$/, "");

    /**
     * Parse list item content, handling both inline formatting and nested blocks.
     * For text with inline formatting (bold, italic, links), we need parseInline.
     * For nested lists or other block elements, we use parse.
     */
    const parseItemContent = (
      itemTokens: (typeof token.items)[0]["tokens"],
      markerIndent: string,
    ) => {
      // Process text tokens' inline children for proper formatting
      return itemTokens
        .map((t, i) => {
          const previous = itemTokens[i - 1];
          const continuesMarkerLine = !previous || previous.type === "checkbox";

          if (t.type === "space") {
            const isBeforeNestedList = itemTokens[i + 1]?.type === "list";
            return isBeforeNestedList ? "" : t.raw;
          } else if (t.type === "list") {
            const nestedList = alignUnderMarker(parseBlock(t), markerIndent);
            return continuesMarkerLine
              ? nestedList
              : `\n${markerIndent}${nestedList}`;
          }

          const isParagraph = t.type === "paragraph" || t.type === "text";
          // Text tokens may have inline children (bold, links, etc.)
          // Paragraphs go inline too: the item separates its own blocks.
          const block =
            isParagraph && "tokens" in t && t.tokens
              ? this.parser.parseInline(joinLoneLineBreaks(t.tokens))
              : parseBlock(t);

          const isAligned = isParagraph || t.type === "html";
          // A <br> breaks the line itself.
          if (continuesMarkerLine || block.startsWith("\n")) {
            return isAligned ? alignUnderMarker(block, markerIndent) : block;
          }

          const ownLines = isAligned
            ? `${markerIndent}${alignUnderMarker(block, markerIndent)}`
            : block;
          return previous.type === "space" ? ownLines : `\n${ownLines}`;
        })
        .join("");
    };

    const markerOf = (item: (typeof token.items)[0], i: number) => {
      if (token.ordered) {
        return `${Number(token.start) + i}. `;
      }

      // Slack has no list syntax: it would display a dash as written.
      const bullet = item.task ? (item.checked ? "☒" : "☐") : "•";
      return `${bullet} `;
    };

    const items = token.items.map((item, i) => {
      const marker = markerOf(item, i);
      const markerIndent = " ".repeat(marker.length);
      return `${marker}${parseItemContent(item.tokens, markerIndent)}`;
    });

    return endLineIfDirectlyFollowed(token, items.join("\n"));
  },

  listitem() {
    return "";
  },

  checkbox() {
    return "";
  },

  paragraph(token) {
    const text = this.parser.parseInline(token.tokens);

    // No blank line after the paragraph: keep the next block off its last line.
    return endLineIfDirectlyFollowed(token, text);
  },

  table(token) {
    const rows = [token.header, ...token.rows].map((row) =>
      row.map((cell) => toPlainText(cell.tokens, this.parser)),
    );
    const columnWidths = token.align.map((_, column) =>
      Math.max(...rows.map((row) => row[column].length)),
    );
    const [header, ...body] = rows.map((row) =>
      row
        .map((cell, column) =>
          pad(cell, columnWidths[column], token.align[column]),
        )
        .join(" | ")
        .trimEnd(),
    );
    const separator = columnWidths
      .map((width) => "-".repeat(width))
      .join("-|-");

    // Escaped after padding: Slack displays an entity as a single character.
    const lines = [header, separator, ...body].map(escapeMrkdwn);

    const codeBlock = ["```", ...lines.map(breakCodeFences), "```"].join("\n");

    // No blank line after the table: keep the next block off the fence line.
    return endLineIfDirectlyFollowed(token, codeBlock);
  },

  tablerow() {
    return "";
  },

  tablecell() {
    return "";
  },

  // #endregion

  // #region Inline-level renderers

  strong(token) {
    const text = this.parser.parseInline(token.tokens);
    return markEachLine(text, "*");
  },

  em(token) {
    const text = this.parser.parseInline(token.tokens);
    return markEachLine(text, "_");
  },

  codespan(token) {
    // A line ending is a space in inline code, which Slack ends with its line.
    return escapeMrkdwn(token.raw.replaceAll("\n", " "));
  },

  br() {
    return "\n";
  },

  del(token) {
    const text = this.parser.parseInline(token.tokens);
    return markEachLine(text, "~");
  },

  link(token) {
    const text = onOneLine(
      this.parser.parseInline(unwrapLinksAndImages(token.tokens)),
    );
    const url = toMrkdwnUrl(token.href);
    if (!url) {
      return text;
    }

    return url === text || url === `mailto:${text}` || !text
      ? `<${url}>`
      : `<${url}|${text}>`;
  },

  image(token) {
    // mrkdwn can't display images, so we link to them. Use Slack Block Kit to show them.
    const url = toMrkdwnUrl(token.href);
    const altText = onOneLine(
      this.parser.parseInline(unwrapLinksAndImages(token.tokens)),
    );
    if (!url) {
      return altText;
    }

    return altText ? `<${url}|${altText}>` : `<${url}>`;
  },

  text(token) {
    return escapeMrkdwn(decodeEntities(token.text));
  },

  // #endregion
} satisfies MarkedExtension["renderer"];

// A <br> alone on its line breaks the line already: the one before it must not.
function joinLoneLineBreaks(tokens: Token[]) {
  return tokens.map((token, i) => {
    const next = tokens[i + 1];
    const afterNext = tokens[i + 2];
    const isBeforeLoneLineBreak =
      next?.type === "br" && (!afterNext || afterNext.raw.startsWith("\n"));

    return isText(token) && isBeforeLoneLineBreak
      ? { ...token, text: token.text.replace(/\n$/, "") }
      : token;
  });
}

function isText(token: Token): token is Tokens.Text {
  return token.type === "text";
}

// Lexed like a hard line-break, so that it is one wherever inline HTML goes.
const lineBreakTag = {
  name: "lineBreakTag",
  level: "inline",
  start(src) {
    return src.search(LINE_BREAK_TAG);
  },
  tokenizer(src) {
    const match = LINE_BREAK_TAG.exec(src);
    return match?.index === 0 ? { type: "br", raw: match[0] } : undefined;
  },
} satisfies TokenizerExtension;

// The spaces around it would end a line and start the next one.
const LINE_BREAK_TAG = / *<br\s*\/?> */i;

// The only way to mention through the API: who writes one means it.
const slackMention = {
  name: "slackMention",
  level: "inline",
  start(src) {
    return src.search(SLACK_MENTION);
  },
  tokenizer(src) {
    // A mention in the text of a link would break the link.
    if (this.lexer.state.inLink) {
      return undefined;
    }

    const match = SLACK_MENTION.exec(src);
    return match?.index === 0
      ? { type: "slackMention", raw: match[0], text: match[0] }
      : undefined;
  },
  renderer(token) {
    return token.raw;
  },
} satisfies TokenizerExtension & RendererExtension;

const tokenizer = {
  html(src) {
    const startsWithMention = src.search(SLACK_MENTION) === src.search(/\S/);
    // marked reads `<!channel>` as HTML. Undefined: not HTML, so a paragraph.
    return startsWithMention ? undefined : false;
  },
} satisfies MarkedExtension["tokenizer"];

// Strict: anything else between the brackets is shown as written.
const SLACK_MENTION =
  /<(?:!(?:channel|here|everyone)|!subteam\^S[A-Z0-9]+|@[UW][A-Z0-9]+|#C[A-Z0-9]+)(?:\|[^<>\n]+)?>/;

function escapeMrkdwn(text: string) {
  return (
    text
      // Escaped characters: https://api.slack.com/reference/surfaces/formatting#escaping
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
  );
}

// marked only decodes the numeric entities of a text, and none in a URL.
export function decodeEntities(text: string) {
  return decodeHTMLStrict(text);
}

function endLineIfDirectlyFollowed(token: Token, block: string) {
  const isDirectlyFollowedByBlock = token.raw.endsWith("\n");
  return isDirectlyFollowedByBlock ? `${block}\n` : block;
}

// Slack quotes one line at a time, except in a code block where it displays the marker.
function quoteEveryLine(text: string) {
  return text.replace(/^(?:.*```\n[\s\S]*?\n```|.*)$/gm, (line) =>
    line ? `> ${line}` : ">",
  );
}

// Slack doesn't render bold nested in bold.
function unwrapBold(tokens: Token[]) {
  return unwrap(tokens, ["strong"]);
}

// Slack doesn't continue formatting on the next line.
function markEachLine(text: string, marker: string) {
  return text
    .split("\n")
    .map((line) => (line ? `${marker}${line}${marker}` : line))
    .join("\n");
}

// Slack doesn't continue a link on the next line.
function onOneLine(text: string) {
  return text.replaceAll("\n", " ");
}

// The first line follows the marker, the next ones align under it.
function alignUnderMarker(text: string, markerIndent: string) {
  return text
    .split("\n")
    .reduce<{ lines: string[]; isInCode: boolean }>(
      ({ lines, isInCode }, line, i) => {
        // Indenting a code block would add spaces to the code itself.
        const isCode = isInCode || line.startsWith("```");
        const isIndented = !isCode && line !== "" && i > 0;
        // A fence can open on a marker's line, when code starts an item.
        const isFence = line.split("```").length === 2;
        return {
          lines: [...lines, isIndented ? `${markerIndent}${line}` : line],
          isInCode: isFence ? !isInCode : isInCode,
        };
      },
      { lines: [], isInCode: false },
    )
    .lines.join("\n");
}

function pad(text: string, width: number, alignment: ColumnAlignment) {
  const padByAlignment = {
    left: () => text.padEnd(width),
    right: () => text.padStart(width),
    center: () =>
      text
        .padStart(text.length + Math.floor((width - text.length) / 2))
        .padEnd(width),
  } satisfies Record<NonNullable<ColumnAlignment>, () => string>;

  return padByAlignment[alignment ?? "left"]();
}

type ColumnAlignment = Tokens.Table["align"][number];

// 3 backticks in a cell would close the code block the table is drawn in.
function breakCodeFences(line: string) {
  return line.replace(/``(?=`)/g, "``\u200b");
}

function toPlainText(tokens: Token[], parser: Parser) {
  const plainTextRenderer: TextRenderer = Object.assign(new TextRenderer(), {
    parser,
    text(token: Tokens.Text | Tokens.Escape) {
      return decodeEntities(token.text);
    },
    // A row is drawn on a single line.
    br() {
      return " ";
    },
    link(token: Tokens.Link) {
      const text = parser.parseInline(token.tokens, plainTextRenderer);
      const url = cleanUrl(decodeEntities(token.href));

      if (!url) {
        return text;
      }

      return url === text || url === `mailto:${text}` || !text
        ? url
        : `${text} (${url})`;
    },
  });

  return parser.parseInline(tokens, plainTextRenderer);
}

// Decoded first: marked leaves the entities of a URL as written.
function toMrkdwnUrl(href: string) {
  const url = escapeMrkdwn(cleanUrl(decodeEntities(href)));
  return STARTS_LIKE_A_MENTION.test(url) ? "" : url;
}

// Slack reads `<!channel|x>`, `<@U123|x>` and `<#C123|x>` as mentions, not links.
const STARTS_LIKE_A_MENTION = /^[!@#]/;

export function cleanUrl(href: string) {
  try {
    return encodeURI(href).replace(/%25/g, "%");
  } catch {
    return href;
  }
}

// Slack can't parse a link nested in another one.
function unwrapLinksAndImages(tokens: Token[]) {
  return unwrap(tokens, ["link", "image"]);
}

function unwrap(tokens: Token[], types: Token["type"][]): Token[] {
  return tokens.flatMap((token) => {
    if (!("tokens" in token) || !token.tokens) {
      return [token];
    }

    const children = unwrap(token.tokens, types);
    return types.includes(token.type)
      ? children
      : [{ ...token, tokens: children }];
  });
}

marked.use({ renderer, tokenizer, extensions: [lineBreakTag, slackMention] });

/**
 * Converts Markdown into a mrkdwn string, to use wherever Slack takes mrkdwn.
 *
 * What mrkdwn can't render is converted to the closest equivalent: headings
 * in bold, images as links, tables as aligned text in a code block.
 *
 * The string is not split: keeping it within the limit of the Slack field
 * you send it to is left to you.
 *
 * @example
 * markdownToSlack("Hello **World**!");
 * // => "Hello *World*!"
 */
export function markdownToSlack(markdown: string): string {
  return marked
    .parse(markdown, {
      // Available options: https://marked.js.org/using_advanced#options
      async: false,
      gfm: true,
    })
    .trimEnd();
}

export function lexMarkdown(markdown: string) {
  // No options: they would replace the defaults, which hold the extensions.
  return marked.lexer(markdown);
}

export function renderMrkdwn(tokens: Token[]) {
  return marked.parser(tokens);
}
