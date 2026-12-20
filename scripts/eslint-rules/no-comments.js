const DIRECTIVE_WITH_REASON = /^\s*(eslint-disable(-next-line|-line)?\s+\S.*\s--\s+\S|@ts-expect-error\s+\S)/;
const DIRECTIVE_WITHOUT_REASON = /^\s*eslint-enable\b/;
const TRIPLE_SLASH_REFERENCE = /^\/\s*<reference\s/;

const isToolDirective = (comment) =>
  DIRECTIVE_WITH_REASON.test(comment.value) ||
  DIRECTIVE_WITHOUT_REASON.test(comment.value) ||
  (comment.type === 'Line' && TRIPLE_SLASH_REFERENCE.test(comment.value));

export const noComments = {
  meta: {
    type: 'suggestion',
    schema: [],
    messages: {
      comment:
        'No comments in code: put the reason in a name, a type, a constant, a test, or docs/. A tool directive states its reason after --.',
    },
  },
  create: (context) => ({
    Program: () => {
      for (const comment of context.sourceCode.getAllComments()) {
        if (comment.type === 'Shebang' || isToolDirective(comment)) continue;
        context.report({ loc: comment.loc, messageId: 'comment' });
      }
    },
  }),
};
