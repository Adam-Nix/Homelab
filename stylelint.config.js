/** @type {import('stylelint').Config} */
export default {
  extends: ['stylelint-config-standard'],
  rules: {
    'selector-class-pattern': [
      '^[a-z][a-zA-Z0-9]*$',
      { message: 'Use camelCase class names in CSS Modules.' },
    ],
    'custom-property-pattern': null,
    // The contrast test reads six-digit colours.
    'color-hex-length': null,
    // Physical properties would need rewriting for right-to-left languages.
    'property-disallowed-list': [
      [
        'margin-left',
        'margin-right',
        'padding-left',
        'padding-right',
        'border-left',
        'border-right',
        'left',
        'right',
        'width',
        'height',
        'min-width',
        'max-width',
        'min-height',
        'max-height',
      ],
      { message: 'Use the logical property instead.', severity: 'error' },
    ],
    'color-no-hex': [true, { message: 'Use a colour token from src/design/tokens.css.' }],
    'selector-pseudo-class-no-unknown': [true, { ignorePseudoClasses: ['global'] }],
    'no-descending-specificity': null,
    'declaration-empty-line-before': null,
  },
  overrides: [
    { files: ['src/design/tokens.css'], rules: { 'color-no-hex': null } },
    { files: ['src/design/print.css'], rules: { 'color-no-hex': null } },
  ],
};
