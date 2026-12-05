/* @ds-bundle: {"format":4,"namespace":"GulDesignSystem_4d3540","components":[{"name":"DOME_PATH","sourcePath":"components/brand/GulMark.jsx"},{"name":"PRAYER_NAMES","sourcePath":"components/brand/GulMark.jsx"},{"name":"GulMark","sourcePath":"components/brand/GulMark.jsx"},{"name":"Lockup","sourcePath":"components/brand/Lockup.jsx"},{"name":"AuthModal","sourcePath":"components/chrome/AuthModal.jsx"},{"name":"Footer","sourcePath":"components/chrome/Footer.jsx"},{"name":"Nav","sourcePath":"components/chrome/Nav.jsx"},{"name":"Button","sourcePath":"components/controls/Button.jsx"},{"name":"Chip","sourcePath":"components/controls/Chip.jsx"},{"name":"Pill","sourcePath":"components/controls/Pill.jsx"},{"name":"SegmentedToggle","sourcePath":"components/controls/SegmentedToggle.jsx"},{"name":"MethodOption","sourcePath":"components/forms/MethodOption.jsx"},{"name":"SearchResult","sourcePath":"components/forms/SearchResult.jsx"},{"name":"TextInput","sourcePath":"components/forms/TextInput.jsx"},{"name":"Aperture","sourcePath":"components/prayer/Aperture.jsx"},{"name":"MonthGrid","sourcePath":"components/prayer/MonthGrid.jsx"},{"name":"PrayerFlower","sourcePath":"components/prayer/PrayerFlower.jsx"},{"name":"SunDisc","sourcePath":"components/prayer/SunDisc.jsx"},{"name":"TimetableRow","sourcePath":"components/prayer/TimetableRow.jsx"},{"name":"Verse","sourcePath":"components/prayer/Verse.jsx"},{"name":"RAMP","sourcePath":"components/prayer/solar-ramp.js"},{"name":"NIGHT_DISC","sourcePath":"components/prayer/solar-ramp.js"},{"name":"Card","sourcePath":"components/surfaces/Card.jsx"},{"name":"InfoCard","sourcePath":"components/surfaces/InfoCard.jsx"},{"name":"Notice","sourcePath":"components/surfaces/Notice.jsx"}],"sourceHashes":{"components/brand/GulMark.jsx":"8b9e2c5cb6fa","components/brand/Lockup.jsx":"916242dac61d","components/chrome/AuthModal.jsx":"0e9526bbe8ab","components/chrome/Footer.jsx":"ca69a4f97b97","components/chrome/Nav.jsx":"b86c381af985","components/controls/Button.jsx":"237f3543530d","components/controls/Chip.jsx":"8b0aaa405fb7","components/controls/Pill.jsx":"90a1db359a04","components/controls/SegmentedToggle.jsx":"0e36bad3020e","components/forms/MethodOption.jsx":"75ea86a1c54a","components/forms/SearchResult.jsx":"9bef19772518","components/forms/TextInput.jsx":"c66a424ffd8f","components/prayer/Aperture.jsx":"f84163d485af","components/prayer/MonthGrid.jsx":"40bcf38bf1d8","components/prayer/PrayerFlower.jsx":"556880340dd0","components/prayer/SunDisc.jsx":"03f10ed5242a","components/prayer/TimetableRow.jsx":"6f9b8afcff63","components/prayer/Verse.jsx":"3a30a7aee664","components/prayer/solar-ramp.js":"866365d2d0a3","components/surfaces/Card.jsx":"4f76e1d7fb78","components/surfaces/InfoCard.jsx":"caf1831f7eac","components/surfaces/Notice.jsx":"f49d59c3c62f","ui_kits/gul-app/App.jsx":"0e5f714d083c","ui_kits/gul-app/HistoryScreen.jsx":"c2203dd928f1","ui_kits/gul-app/SettingsScreen.jsx":"fe23331a1f93","ui_kits/gul-app/TimetableScreen.jsx":"500d912c1258","ui_kits/gul-app/TodayScreen.jsx":"4b2cbeb71ee9","ui_kits/gul-app/data.js":"b8149ca76505"},"inlinedExternals":[],"unexposedExports":[{"name":"fmtMinutes","sourcePath":"components/prayer/solar-ramp.js"},{"name":"skyGradient","sourcePath":"components/prayer/solar-ramp.js"},{"name":"solarColour","sourcePath":"components/prayer/solar-ramp.js"}]} */

(() => {

const __ds_ns = (window.GulDesignSystem_4d3540 = window.GulDesignSystem_4d3540 || {});

const __ds_scope = {};

(__ds_ns.__errors = __ds_ns.__errors || []);

// components/brand/GulMark.jsx
try { (() => {
function _extends() { return _extends = Object.assign ? Object.assign.bind() : function (n) { for (var e = 1; e < arguments.length; e++) { var t = arguments[e]; for (var r in t) ({}).hasOwnProperty.call(t, r) && (n[r] = t[r]); } return n; }, _extends.apply(null, arguments); }
/* The petal IS the dome — the dome silhouette, stretched. Flat base, haunches
   swelling past the base, a point at the top. Construction: base on r=5.6,
   haunches widest on r=14, apex on r=27.6, five copies at 72°, Fajr at the top
   then clockwise. Do not redraw this path. */
const DOME_PATH = 'M-5.2 0 C-8 -4.84 -8 -9.68 -7.04 -13.2 C-5.28 -16.72 -2.4 -19.36 0 -22 C2.4 -19.36 5.28 -16.72 7.04 -13.2 C8 -9.68 8 -4.84 5.2 0 Z';
const PRAYER_NAMES = ['Fajr', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'];
const TONES = {
  cream: {
    petal: '#F2EDE3',
    disc: 'var(--pn-sun)'
  },
  ink: {
    petal: '#05080A',
    disc: '#05080A'
  },
  mono: {
    petal: '#F2EDE3',
    disc: '#F2EDE3'
  },
  brass: {
    petal: '#E9B366',
    disc: '#E9B366'
  },
  night: {
    petal: '#F2EDE3',
    disc: 'var(--pn-night-disc)'
  }
};
function GulMark({
  size = 120,
  noted = 5,
  tone = 'cream',
  discColor,
  discRadius = 7.4,
  glow = 0,
  openIndex = -1,
  style,
  className,
  ...rest
}) {
  const t = TONES[tone] || TONES.cream;
  const open = Array.isArray(noted) ? noted : PRAYER_NAMES.map((_, i) => i < noted);
  const disc = discColor || t.disc;
  return /*#__PURE__*/React.createElement("svg", _extends({
    viewBox: "0 0 64 64",
    width: size,
    height: size,
    role: "img",
    "aria-label": open.filter(Boolean).length + ' of five petals open',
    className: ['gul-mark', className].filter(Boolean).join(' '),
    style: {
      overflow: 'visible',
      ...style
    }
  }, rest), /*#__PURE__*/React.createElement("g", null, open.map((on, i) => /*#__PURE__*/React.createElement("path", {
    key: i,
    className: 'petal' + (i === openIndex ? ' opened' : ''),
    d: DOME_PATH,
    fill: on ? t.petal : 'none',
    stroke: on ? 'none' : t.petal,
    strokeWidth: on ? 0 : 1.1,
    opacity: on ? 1 : 0.4,
    transform: 'translate(32,32) rotate(' + i * 72 + ') translate(0,-5.6)',
    style: {
      transition: 'all var(--pn-dur-grow) var(--pn-ease)'
    }
  }))), /*#__PURE__*/React.createElement("circle", {
    cx: "32",
    cy: "32",
    r: discRadius,
    fill: disc,
    style: {
      transition: 'all var(--pn-dur-sun) linear',
      filter: glow ? 'drop-shadow(0 0 ' + glow + 'px ' + disc + ')' : undefined
    }
  }));
}
Object.assign(__ds_scope, { DOME_PATH, PRAYER_NAMES, GulMark });
})(); } catch (e) { __ds_ns.__errors.push({ path: "components/brand/GulMark.jsx", error: String((e && e.message) || e) }); }

// components/brand/Lockup.jsx
try { (() => {
function _extends() { return _extends = Object.assign ? Object.assign.bind() : function (n) { for (var e = 1; e < arguments.length; e++) { var t = arguments[e]; for (var r in t) ({}).hasOwnProperty.call(t, r) && (n[r] = t[r]); } return n; }, _extends.apply(null, arguments); }
/* GUL, set in Instrument Serif at .16em, with the mark. Outline the wordmark
   before production hand-off — the SVG lockups reference the font by name. */
function Lockup({
  variant = 'horizontal',
  size = 34,
  slogan = false,
  tone = 'cream',
  style,
  ...rest
}) {
  const ink = tone === 'ink';
  const stacked = variant === 'stacked';
  return /*#__PURE__*/React.createElement("span", _extends({
    style: {
      display: 'inline-flex',
      alignItems: 'center',
      gap: stacked ? 14 : 12,
      flexDirection: stacked ? 'column' : 'row',
      ...style
    }
  }, rest), /*#__PURE__*/React.createElement(__ds_scope.GulMark, {
    size: size,
    noted: 5,
    tone: ink ? 'ink' : 'cream'
  }), /*#__PURE__*/React.createElement("span", {
    style: {
      fontFamily: 'var(--pn-display)',
      fontSize: size * 0.7,
      letterSpacing: 'var(--pn-track-wordmark)',
      color: ink ? 'var(--pn-page)' : 'var(--pn-ink)',
      lineHeight: 1
    }
  }, "GUL"), slogan && /*#__PURE__*/React.createElement("span", {
    style: {
      fontSize: 10.5,
      letterSpacing: '.2em',
      textTransform: 'uppercase',
      paddingLeft: stacked ? 0 : 13,
      borderLeft: stacked ? 'none' : '1px solid var(--pn-line-soft)',
      background: 'var(--gul-ramp)',
      WebkitBackgroundClip: 'text',
      backgroundClip: 'text',
      WebkitTextFillColor: 'transparent',
      color: 'transparent'
    }
  }, "Pray your five."));
}
Object.assign(__ds_scope, { Lockup });
})(); } catch (e) { __ds_ns.__errors.push({ path: "components/brand/Lockup.jsx", error: String((e && e.message) || e) }); }

// components/chrome/Footer.jsx
try { (() => {
function _extends() { return _extends = Object.assign ? Object.assign.bind() : function (n) { for (var e = 1; e < arguments.length; e++) { var t = arguments[e]; for (var r in t) ({}).hasOwnProperty.call(t, r) && (n[r] = t[r]); } return n; }, _extends.apply(null, arguments); }
/* Mark, slogan, and the two honest sentences about where the data lives. */
function Footer({
  note = 'Times are computed astronomically in your browser. Notes are encrypted in transit and visible only to you.',
  style,
  ...rest
}) {
  return /*#__PURE__*/React.createElement("footer", _extends({
    style: {
      display: 'flex',
      alignItems: 'center',
      gap: 12,
      flexWrap: 'wrap',
      padding: '28px var(--pn-page-x) 40px',
      borderTop: '1px solid var(--pn-line-soft)',
      fontSize: 'var(--pn-size-ui)',
      color: 'var(--pn-muted)',
      ...style
    }
  }, rest), /*#__PURE__*/React.createElement(__ds_scope.GulMark, {
    size: 26,
    noted: 5
  }), /*#__PURE__*/React.createElement("span", null, "GUL \u2014 Pray your five."), /*#__PURE__*/React.createElement("span", {
    style: {
      color: 'var(--pn-faint)'
    }
  }, note));
}
Object.assign(__ds_scope, { Footer });
})(); } catch (e) { __ds_ns.__errors.push({ path: "components/chrome/Footer.jsx", error: String((e && e.message) || e) }); }

// components/controls/Button.jsx
try { (() => {
function _extends() { return _extends = Object.assign ? Object.assign.bind() : function (n) { for (var e = 1; e < arguments.length; e++) { var t = arguments[e]; for (var r in t) ({}).hasOwnProperty.call(t, r) && (n[r] = t[r]); } return n; }, _extends.apply(null, arguments); }
/* Gul has exactly one filled button — cream, not gold. Gold is the sun and
   nothing else, so there are no gold buttons and no gold borders anywhere. */
const BASE = {
  fontFamily: 'inherit',
  cursor: 'pointer',
  transition: 'all var(--pn-dur-tap) var(--pn-ease)'
};
const VARIANTS = {
  primary: {
    marginTop: 6,
    width: '100%',
    maxWidth: 380,
    padding: '15px 0',
    border: 'none',
    borderRadius: 'var(--pn-r-pill)',
    background: 'var(--pn-primary-face)',
    color: 'var(--pn-page)',
    fontSize: 15,
    fontWeight: 500
  },
  outline: {
    padding: '13px 22px',
    minHeight: 44,
    borderRadius: 'var(--pn-r-pill)',
    border: '1px solid var(--pn-line-strong)',
    background: 'transparent',
    color: 'var(--pn-ink-2)',
    fontSize: 14.5
  },
  nav: {
    padding: '11px 15px',
    borderRadius: 'var(--pn-r-pill)',
    border: '1px solid var(--pn-line-strong)',
    background: 'transparent',
    color: 'var(--pn-ink-2)',
    fontSize: 13,
    whiteSpace: 'nowrap'
  },
  auth: {
    padding: '9px 18px',
    minHeight: 40,
    borderRadius: 'var(--pn-r-pill)',
    border: '1px solid var(--pn-line-strong)',
    background: 'transparent',
    color: 'var(--pn-ink-2)',
    fontSize: 12.5,
    whiteSpace: 'nowrap'
  },
  link: {
    background: 'none',
    border: 'none',
    color: 'var(--pn-label)',
    fontSize: 12.5,
    padding: 6
  }
};
function Button({
  variant = 'primary',
  noted = false,
  signed = false,
  wide = false,
  disabled = false,
  children,
  style,
  onClick,
  ...rest
}) {
  const [hover, setHover] = React.useState(false);
  let s = {
    ...BASE,
    ...VARIANTS[variant],
    ...(wide ? {
      width: '100%'
    } : null)
  };
  if (variant === 'primary' && noted) {
    s = {
      ...s,
      background: 'transparent',
      border: '1px solid var(--pn-line-strong)',
      color: 'var(--pn-muted)'
    };
  }
  if (variant === 'auth' && signed) {
    s = {
      ...s,
      borderColor: 'var(--pn-on-line)',
      color: 'var(--pn-on-text)'
    };
  }
  if (hover && !disabled) {
    if (variant === 'primary' && !noted) s = {
      ...s,
      background: 'var(--pn-sun-pale)'
    };else if (variant === 'link') s = {
      ...s,
      color: 'var(--pn-sun-pale)'
    };else s = {
      ...s,
      borderColor: 'var(--pn-sun)',
      color: 'var(--pn-sun-pale)'
    };
  }
  if (disabled) s = {
    ...s,
    opacity: 0.45,
    cursor: 'default'
  };
  return /*#__PURE__*/React.createElement("button", _extends({
    type: "button",
    disabled: disabled,
    onClick: disabled ? undefined : onClick,
    onMouseEnter: () => setHover(true),
    onMouseLeave: () => setHover(false),
    style: {
      ...s,
      ...style
    }
  }, rest), children);
}
Object.assign(__ds_scope, { Button });
})(); } catch (e) { __ds_ns.__errors.push({ path: "components/controls/Button.jsx", error: String((e && e.message) || e) }); }

// components/chrome/Nav.jsx
try { (() => {
function _extends() { return _extends = Object.assign ? Object.assign.bind() : function (n) { for (var e = 1; e < arguments.length; e++) { var t = arguments[e]; for (var r in t) ({}).hasOwnProperty.call(t, r) && (n[r] = t[r]); } return n; }, _extends.apply(null, arguments); }
/* Sticky, blurred, one hairline. Four tabs and a sign-in — the slogan is the
   first thing to drop when the bar gets tight. */
function Nav({
  links = ['Today', 'Timetable', 'History', 'Settings'],
  active = 'Today',
  account,
  onNavigate,
  onAccount,
  slogan = true,
  style,
  ...rest
}) {
  return /*#__PURE__*/React.createElement("header", _extends({
    style: {
      position: 'sticky',
      top: 0,
      zIndex: 20,
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'space-between',
      padding: '16px var(--pn-page-x)',
      background: 'color-mix(in srgb, var(--pn-page) 82%, transparent)',
      backdropFilter: 'blur(14px)',
      borderBottom: '1px solid var(--pn-line-soft)',
      ...style
    }
  }, rest), /*#__PURE__*/React.createElement(__ds_scope.Lockup, {
    size: 34,
    slogan: slogan
  }), /*#__PURE__*/React.createElement("nav", {
    style: {
      display: 'flex',
      gap: 'clamp(14px, 3vw, 34px)'
    }
  }, links.map(l => /*#__PURE__*/React.createElement("a", {
    key: l,
    href: '#' + l.toLowerCase(),
    onClick: e => {
      if (onNavigate) {
        e.preventDefault();
        onNavigate(l);
      }
    },
    style: {
      fontSize: 'var(--pn-size-label)',
      letterSpacing: 'var(--pn-track-label)',
      textTransform: 'uppercase',
      textDecoration: 'none',
      color: l === active ? 'var(--pn-sun-pale)' : 'var(--pn-label)',
      transition: 'color var(--pn-dur-tap) var(--pn-ease)'
    }
  }, l))), /*#__PURE__*/React.createElement(__ds_scope.Button, {
    variant: "auth",
    signed: !!account,
    onClick: onAccount
  }, account || 'Sign in'));
}
Object.assign(__ds_scope, { Nav });
})(); } catch (e) { __ds_ns.__errors.push({ path: "components/chrome/Nav.jsx", error: String((e && e.message) || e) }); }

// components/controls/Chip.jsx
try { (() => {
function _extends() { return _extends = Object.assign ? Object.assign.bind() : function (n) { for (var e = 1; e < arguments.length; e++) { var t = arguments[e]; for (var r in t) ({}).hasOwnProperty.call(t, r) && (n[r] = t[r]); } return n; }, _extends.apply(null, arguments); }
/* A quick-city chip. `on` is the current place, not a preference. */
function Chip({
  label,
  on = false,
  onClick,
  style,
  ...rest
}) {
  return /*#__PURE__*/React.createElement("button", _extends({
    type: "button",
    onClick: onClick,
    style: {
      padding: '10px 16px',
      minHeight: 44,
      borderRadius: 'var(--pn-r-pill)',
      border: '1px solid ' + (on ? 'var(--pn-on-line)' : 'var(--pn-line-strong)'),
      background: on ? 'var(--pn-on-tint-soft)' : 'transparent',
      color: on ? 'var(--pn-on-text)' : 'var(--pn-ink-2)',
      fontSize: 13,
      fontFamily: 'inherit',
      cursor: 'pointer',
      transition: 'all var(--pn-dur-tap) var(--pn-ease)',
      ...style
    }
  }, rest), label);
}
Object.assign(__ds_scope, { Chip });
})(); } catch (e) { __ds_ns.__errors.push({ path: "components/controls/Chip.jsx", error: String((e && e.message) || e) }); }

// components/controls/Pill.jsx
try { (() => {
function _extends() { return _extends = Object.assign ? Object.assign.bind() : function (n) { for (var e = 1; e < arguments.length; e++) { var t = arguments[e]; for (var r in t) ({}).hasOwnProperty.call(t, r) && (n[r] = t[r]); } return n; }, _extends.apply(null, arguments); }
/* One pill per prayer. Open means the person noted it — a filled glyph and a
   green tint. Closed is not a failure state and is never red. */
function Pill({
  label,
  open = false,
  onClick,
  style,
  ...rest
}) {
  return /*#__PURE__*/React.createElement("button", _extends({
    type: "button",
    onClick: onClick,
    style: {
      display: 'flex',
      alignItems: 'center',
      gap: 7,
      padding: '11px 13px',
      minHeight: 44,
      borderRadius: 'var(--pn-r-pill)',
      fontSize: 12,
      whiteSpace: 'nowrap',
      fontFamily: 'inherit',
      cursor: 'pointer',
      background: open ? 'var(--pn-on-tint)' : 'transparent',
      border: '1px solid ' + (open ? 'var(--pn-on-line)' : 'var(--pn-pill-line)'),
      color: open ? 'var(--pn-on-text)' : 'var(--pn-pill-text)',
      transition: 'all var(--pn-dur-tap) var(--pn-ease)',
      ...style
    }
  }, rest), /*#__PURE__*/React.createElement("span", {
    style: {
      fontSize: 10.5,
      color: open ? 'var(--pn-leaf)' : 'var(--pn-faint)'
    }
  }, open ? '●' : '○'), /*#__PURE__*/React.createElement("span", {
    style: {
      whiteSpace: 'nowrap'
    }
  }, label));
}
Object.assign(__ds_scope, { Pill });
})(); } catch (e) { __ds_ns.__errors.push({ path: "components/controls/Pill.jsx", error: String((e && e.message) || e) }); }

// components/controls/SegmentedToggle.jsx
try { (() => {
function _extends() { return _extends = Object.assign ? Object.assign.bind() : function (n) { for (var e = 1; e < arguments.length; e++) { var t = arguments[e]; for (var r in t) ({}).hasOwnProperty.call(t, r) && (n[r] = t[r]); } return n; }, _extends.apply(null, arguments); }
/* Asr madhab and the high-latitude rule. Two or three segments, equal width. */
function SegmentedToggle({
  options = [],
  value,
  onChange,
  style,
  ...rest
}) {
  const three = options.length > 2;
  return /*#__PURE__*/React.createElement("div", _extends({
    style: {
      display: 'flex',
      gap: 9,
      maxWidth: three ? 560 : 420,
      ...style
    }
  }, rest), options.map(o => {
    const on = o.value === value;
    return /*#__PURE__*/React.createElement("button", {
      key: o.value,
      type: "button",
      onClick: () => onChange && onChange(o.value),
      style: {
        flex: 1,
        padding: '13px 0',
        minHeight: 44,
        textAlign: 'center',
        border: '1px solid ' + (on ? 'var(--pn-on-line)' : 'var(--pn-line-strong)'),
        borderRadius: 'var(--pn-r-seg)',
        background: on ? 'var(--pn-on-tint)' : 'transparent',
        fontSize: three ? 12.5 : 13.5,
        fontFamily: 'inherit',
        cursor: 'pointer',
        color: on ? 'var(--pn-on-text)' : 'var(--pn-muted)',
        transition: 'all var(--pn-dur-tap) var(--pn-ease)'
      }
    }, o.label);
  }));
}
Object.assign(__ds_scope, { SegmentedToggle });
})(); } catch (e) { __ds_ns.__errors.push({ path: "components/controls/SegmentedToggle.jsx", error: String((e && e.message) || e) }); }

// components/forms/MethodOption.jsx
try { (() => {
function _extends() { return _extends = Object.assign ? Object.assign.bind() : function (n) { for (var e = 1; e < arguments.length; e++) { var t = arguments[e]; for (var r in t) ({}).hasOwnProperty.call(t, r) && (n[r] = t[r]); } return n; }, _extends.apply(null, arguments); }
/* A calculation-convention row. The note is not optional: the setting has to
   say what it means in practice, in plain words, on the same row. */
function MethodOption({
  name,
  note,
  on = false,
  onClick,
  style,
  ...rest
}) {
  return /*#__PURE__*/React.createElement("button", _extends({
    type: "button",
    onClick: onClick,
    style: {
      padding: '15px 16px',
      borderRadius: 'var(--pn-r-well)',
      textAlign: 'left',
      border: '1px solid ' + (on ? 'var(--pn-on-line)' : 'var(--pn-line)'),
      background: on ? 'var(--pn-on-tint-faint)' : 'var(--pn-card)',
      display: 'flex',
      flexDirection: 'column',
      gap: 4,
      fontFamily: 'inherit',
      cursor: 'pointer',
      width: '100%',
      transition: 'all var(--pn-dur-tap) var(--pn-ease)',
      ...style
    }
  }, rest), /*#__PURE__*/React.createElement("span", {
    style: {
      fontSize: 15,
      color: 'var(--pn-ink-2)'
    }
  }, name), note && /*#__PURE__*/React.createElement("span", {
    style: {
      fontSize: 12.5,
      lineHeight: 1.45,
      color: 'var(--pn-muted)'
    }
  }, note));
}
Object.assign(__ds_scope, { MethodOption });
})(); } catch (e) { __ds_ns.__errors.push({ path: "components/forms/MethodOption.jsx", error: String((e && e.message) || e) }); }

// components/forms/SearchResult.jsx
try { (() => {
function _extends() { return _extends = Object.assign ? Object.assign.bind() : function (n) { for (var e = 1; e < arguments.length; e++) { var t = arguments[e]; for (var r in t) ({}).hasOwnProperty.call(t, r) && (n[r] = t[r]); } return n; }, _extends.apply(null, arguments); }
/* A gazetteer hit. The timezone is shown because it is what makes the times
   trustworthy — the same city name exists in several of them. */
function SearchResult({
  name,
  tz,
  onClick,
  style,
  ...rest
}) {
  const [hover, setHover] = React.useState(false);
  return /*#__PURE__*/React.createElement("button", _extends({
    type: "button",
    onClick: onClick,
    onMouseEnter: () => setHover(true),
    onMouseLeave: () => setHover(false),
    style: {
      display: 'flex',
      justifyContent: 'space-between',
      gap: 10,
      alignItems: 'baseline',
      padding: '11px 14px',
      minHeight: 44,
      border: 'none',
      borderRadius: 'var(--pn-r-hit)',
      background: hover ? 'var(--pn-line-soft)' : 'transparent',
      color: 'var(--pn-ink-2)',
      fontSize: 14,
      textAlign: 'left',
      fontFamily: 'inherit',
      cursor: 'pointer',
      width: '100%',
      transition: 'background var(--pn-dur-tap) var(--pn-ease)',
      ...style
    }
  }, rest), /*#__PURE__*/React.createElement("span", null, name), tz && /*#__PURE__*/React.createElement("span", {
    style: {
      fontSize: 11.5,
      color: 'var(--pn-faint)',
      whiteSpace: 'nowrap'
    }
  }, tz.replace('_', ' ')));
}
Object.assign(__ds_scope, { SearchResult });
})(); } catch (e) { __ds_ns.__errors.push({ path: "components/forms/SearchResult.jsx", error: String((e && e.message) || e) }); }

// components/forms/TextInput.jsx
try { (() => {
function _extends() { return _extends = Object.assign ? Object.assign.bind() : function (n) { for (var e = 1; e < arguments.length; e++) { var t = arguments[e]; for (var r in t) ({}).hasOwnProperty.call(t, r) && (n[r] = t[r]); } return n; }, _extends.apply(null, arguments); }
/* Two shapes only: a 14px-radius field in the auth card, and a pill-shaped
   search field in Settings. Focus takes the sun colour — the one place gold
   touches a control, because it is a light being cast on the field. */
function TextInput({
  variant = 'field',
  value,
  onChange,
  placeholder,
  type = 'text',
  style,
  ...rest
}) {
  const [focus, setFocus] = React.useState(false);
  const pill = variant === 'search';
  return /*#__PURE__*/React.createElement("input", _extends({
    type: type,
    value: value,
    placeholder: placeholder,
    onChange: onChange,
    onFocus: () => setFocus(true),
    onBlur: () => setFocus(false),
    autoComplete: "off",
    style: {
      width: '100%',
      padding: pill ? '13px 18px' : '13px 16px',
      minHeight: 48,
      borderRadius: pill ? 'var(--pn-r-pill)' : 'var(--pn-r-input)',
      border: '1px solid ' + (focus ? 'var(--pn-sun)' : 'var(--pn-line-strong)'),
      background: 'var(--pn-card)',
      color: 'var(--pn-ink-2)',
      fontFamily: 'inherit',
      fontSize: 14,
      outline: 'none',
      textAlign: 'left',
      transition: 'border-color var(--pn-dur-tap) var(--pn-ease)',
      ...style
    }
  }, rest));
}
Object.assign(__ds_scope, { TextInput });
})(); } catch (e) { __ds_ns.__errors.push({ path: "components/forms/TextInput.jsx", error: String((e && e.message) || e) }); }

// components/prayer/MonthGrid.jsx
try { (() => {
function _extends() { return _extends = Object.assign ? Object.assign.bind() : function (n) { for (var e = 1; e < arguments.length; e++) { var t = arguments[e]; for (var r in t) ({}).hasOwnProperty.call(t, r) && (n[r] = t[r]); } return n; }, _extends.apply(null, arguments); }
const DOW = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

/* The garden. One flower per day, Monday-first. Nothing is summed, ranked or
   compared: the calendar is the record and the record is the reward. */
function MonthGrid({
  days = [],
  leadingBlanks = 0,
  todayIndex = -1,
  style,
  ...rest
}) {
  return /*#__PURE__*/React.createElement("div", _extends({
    style: {
      display: 'grid',
      gridTemplateColumns: 'repeat(7, 1fr)',
      gap: 6,
      ...style
    }
  }, rest), DOW.map(d => /*#__PURE__*/React.createElement("div", {
    key: d,
    style: {
      fontSize: 9.5,
      letterSpacing: '.14em',
      textTransform: 'uppercase',
      color: 'var(--pn-faint)',
      textAlign: 'center',
      paddingBottom: 4
    }
  }, d)), Array.from({
    length: leadingBlanks
  }).map((_, i) => /*#__PURE__*/React.createElement("div", {
    key: 'b' + i
  })), days.map((d, i) => {
    const today = i === todayIndex;
    return /*#__PURE__*/React.createElement("div", {
      key: i,
      style: {
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: 2,
        padding: '6px 0 8px',
        borderRadius: 'var(--pn-r-cell)',
        border: today ? '1px solid var(--pn-on-line)' : undefined,
        background: today ? 'var(--pn-on-tint-faint)' : undefined,
        opacity: d.future ? 0.38 : 1
      }
    }, /*#__PURE__*/React.createElement(__ds_scope.GulMark, {
      size: 30,
      noted: d.noted || 0
    }), /*#__PURE__*/React.createElement("div", {
      style: {
        fontSize: 10,
        color: today ? 'var(--pn-on-text)' : 'var(--pn-label)'
      }
    }, d.day));
  }));
}
Object.assign(__ds_scope, { MonthGrid });
})(); } catch (e) { __ds_ns.__errors.push({ path: "components/prayer/MonthGrid.jsx", error: String((e && e.message) || e) }); }

// components/prayer/Verse.jsx
try { (() => {
function _extends() { return _extends = Object.assign ? Object.assign.bind() : function (n) { for (var e = 1; e < arguments.length; e++) { var t = arguments[e]; for (var r in t) ({}).hasOwnProperty.call(t, r) && (n[r] = t[r]); } return n; }, _extends.apply(null, arguments); }
/* A verse, in English only, set in display italic. Never animated, never
   decorative, never tappable. The reference is always named. */
function Verse({
  translation,
  reference,
  variant = 'band',
  style,
  ...rest
}) {
  if (variant === 'inset') {
    return /*#__PURE__*/React.createElement("blockquote", _extends({
      style: {
        margin: '2px 0 6px',
        padding: '16px 18px',
        border: '1px solid var(--pn-line-soft)',
        borderRadius: 'var(--pn-r-well)',
        background: 'rgba(242,237,227,.02)',
        display: 'grid',
        gap: 10,
        ...style
      }
    }, rest), /*#__PURE__*/React.createElement("p", {
      style: {
        margin: 0,
        fontFamily: 'var(--pn-display)',
        fontStyle: 'italic',
        fontSize: 15.5,
        lineHeight: 1.55,
        color: 'var(--pn-ink-2)'
      }
    }, translation), reference && /*#__PURE__*/React.createElement("cite", {
      style: {
        fontStyle: 'normal',
        fontSize: 10,
        letterSpacing: 'var(--pn-track-label)',
        textTransform: 'uppercase',
        color: 'var(--pn-label)'
      }
    }, reference));
  }
  return /*#__PURE__*/React.createElement("section", _extends({
    style: {
      textAlign: 'center',
      padding: 'clamp(48px, 9vh, 96px) 24px',
      borderTop: '1px solid var(--pn-line-soft)',
      borderBottom: '1px solid var(--pn-line-soft)',
      background: 'var(--pn-surface)',
      display: 'grid',
      gap: 18,
      justifyItems: 'center',
      ...style
    }
  }, rest), translation && /*#__PURE__*/React.createElement("div", {
    style: {
      fontFamily: 'var(--pn-display)',
      fontStyle: 'italic',
      fontSize: 'clamp(22px, 2.8vw, 31px)',
      lineHeight: 1.45,
      color: 'var(--pn-ink)',
      maxWidth: '34ch'
    }
  }, translation), reference && /*#__PURE__*/React.createElement("div", {
    style: {
      fontSize: 'var(--pn-size-label)',
      letterSpacing: 'var(--pn-track-label)',
      textTransform: 'uppercase',
      color: 'var(--pn-label)'
    }
  }, reference));
}
Object.assign(__ds_scope, { Verse });
})(); } catch (e) { __ds_ns.__errors.push({ path: "components/prayer/Verse.jsx", error: String((e && e.message) || e) }); }

// components/chrome/AuthModal.jsx
try { (() => {
function _extends() { return _extends = Object.assign ? Object.assign.bind() : function (n) { for (var e = 1; e < arguments.length; e++) { var t = arguments[e]; for (var r in t) ({}).hasOwnProperty.call(t, r) && (n[r] = t[r]); } return n; }, _extends.apply(null, arguments); }
/* The account card. It is called a garden because the Qur'an calls it one —
   and the verse is named, which is the difference between a promise and a
   decoration. Staying local is always an offered choice, never a dead end. */
function AuthModal({
  open = true,
  title = 'Your garden, everywhere',
  verse = '“Successful indeed are the believers … and those who guard their prayers. It is they who will inherit Firdaus — there they will remain forever.”',
  reference = "Qur'an 23:1, 9–11",
  sub = 'An account keeps your notes safe and shows the same flower on every device. Email and a password is all it takes.',
  error = '',
  onSignIn,
  onSignUp,
  onReset,
  onClose,
  style,
  ...rest
}) {
  if (!open) return null;
  return /*#__PURE__*/React.createElement("div", _extends({
    style: {
      position: 'fixed',
      inset: 0,
      zIndex: 60,
      background: 'rgba(4,7,14,.72)',
      backdropFilter: 'blur(8px)',
      display: 'grid',
      placeItems: 'center',
      padding: 20,
      ...style
    }
  }, rest), /*#__PURE__*/React.createElement("div", {
    role: "dialog",
    "aria-modal": "true",
    style: {
      width: 'min(400px, 100%)',
      background: 'var(--pn-card)',
      border: '1px solid var(--pn-line)',
      borderRadius: 'var(--pn-r-card)',
      padding: '34px 30px',
      display: 'flex',
      flexDirection: 'column',
      gap: 12,
      alignItems: 'stretch',
      textAlign: 'center'
    }
  }, /*#__PURE__*/React.createElement(__ds_scope.GulMark, {
    size: 44,
    noted: 5,
    style: {
      margin: '0 auto'
    }
  }), /*#__PURE__*/React.createElement("div", {
    style: {
      fontFamily: 'var(--pn-display)',
      fontSize: 'var(--pn-size-title)',
      color: 'var(--pn-ink)'
    }
  }, title), verse && /*#__PURE__*/React.createElement(__ds_scope.Verse, {
    variant: "inset",
    translation: verse,
    reference: reference,
    style: {
      textAlign: 'left'
    }
  }), /*#__PURE__*/React.createElement("p", {
    style: {
      margin: 0,
      fontSize: 13,
      lineHeight: 1.6,
      color: 'var(--pn-muted)'
    }
  }, sub), /*#__PURE__*/React.createElement(__ds_scope.TextInput, {
    type: "email",
    placeholder: "Email"
  }), /*#__PURE__*/React.createElement(__ds_scope.TextInput, {
    type: "password",
    placeholder: "Password (6+ characters)"
  }), /*#__PURE__*/React.createElement("div", {
    style: {
      minHeight: 18,
      fontSize: 12.5,
      color: 'var(--pn-wilt-text)'
    }
  }, error), /*#__PURE__*/React.createElement(__ds_scope.Button, {
    variant: "primary",
    style: {
      maxWidth: 'none',
      marginTop: 0
    },
    onClick: onSignIn
  }, "Sign in"), /*#__PURE__*/React.createElement(__ds_scope.Button, {
    variant: "outline",
    wide: true,
    onClick: onSignUp
  }, "Create an account"), /*#__PURE__*/React.createElement(__ds_scope.Button, {
    variant: "link",
    onClick: onReset
  }, "Forgot password?"), /*#__PURE__*/React.createElement(__ds_scope.Button, {
    variant: "link",
    onClick: onClose
  }, "Not now \u2014 stay local")));
}
Object.assign(__ds_scope, { AuthModal });
})(); } catch (e) { __ds_ns.__errors.push({ path: "components/chrome/AuthModal.jsx", error: String((e && e.message) || e) }); }

// components/prayer/solar-ramp.js
try { (() => {
/* Gul's solar ramp — eleven stops, interpolated by the sun's REAL altitude.
   Lifted from the product's solar engine so recreations colour the disc the
   same way the app does. The setting sun runs warmer than the rising sun at
   the same angle, because dusk should not look like dawn. */
const RAMP = [{
  at: -40,
  c: [42, 38, 58]
}, {
  at: -30,
  c: [86, 54, 66]
}, {
  at: -22,
  c: [150, 70, 62]
}, {
  at: -14,
  c: [186, 84, 58]
}, {
  at: -5,
  c: [214, 100, 52]
}, {
  at: 1,
  c: [226, 120, 54]
}, {
  at: 8,
  c: [235, 148, 70]
}, {
  at: 20,
  c: [242, 184, 100]
}, {
  at: 40,
  c: [249, 222, 158]
}, {
  at: 58,
  c: [253, 241, 210]
}, {
  at: 70,
  c: [255, 251, 238]
}];
const NIGHT_DISC = '#9AA6AE';

/** Sun colour for an altitude in degrees. Pass afternoon=true after solar noon. */
function solarColour(alt, afternoon) {
  let lo = RAMP[0],
    hi = RAMP[RAMP.length - 1];
  for (let i = 0; i < RAMP.length - 1; i++) {
    if (alt >= RAMP[i].at && alt <= RAMP[i + 1].at) {
      lo = RAMP[i];
      hi = RAMP[i + 1];
      break;
    }
  }
  const k = Math.max(0, Math.min(1, (alt - lo.at) / (hi.at - lo.at || 1)));
  const mix = lo.c.map((v, j) => v + (hi.c[j] - v) * k);
  const warm = afternoon && alt < 30 ? [10, -6, -12] : [0, 0, 0];
  const o = mix.map((v, j) => Math.max(0, Math.min(255, Math.round(v + warm[j]))));
  return 'rgb(' + o[0] + ', ' + o[1] + ', ' + o[2] + ')';
}

/** The aperture sky for an altitude. Rise and set differ on purpose. */
function skyGradient(alt, rising) {
  if (alt > 26) return 'linear-gradient(180deg,#4E82AC,#9FBFD4 52%,#E4D6BE)';
  if (alt > 8) return 'linear-gradient(180deg,#5F82A6,#BCAE96 58%,#E9BE87)';
  if (alt > 0) return rising ? 'linear-gradient(180deg,#2C3856,#AE6741 60%,#E9B366)' : 'linear-gradient(180deg,#2A2C4C,#9E4E3F 58%,#DE8B52)';
  if (alt > -11) return 'linear-gradient(180deg,#0D1424,#312848 54%,#66313A)';
  return 'linear-gradient(180deg,#04070E,#091120 60%,#0F1A26)';
}

/** "5:12 pm" from minutes past local midnight. */
function fmtMinutes(m) {
  const t = (Math.round(m) % 1440 + 1440) % 1440;
  const h = Math.floor(t / 60),
    mm = t % 60;
  const ap = h < 12 ? 'am' : 'pm';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return h12 + ':' + String(mm).padStart(2, '0') + ' ' + ap;
}
Object.assign(__ds_scope, { RAMP, NIGHT_DISC, solarColour, skyGradient, fmtMinutes });
})(); } catch (e) { __ds_ns.__errors.push({ path: "components/prayer/solar-ramp.js", error: String((e && e.message) || e) }); }

// components/prayer/Aperture.jsx
try { (() => {
function _extends() { return _extends = Object.assign ? Object.assign.bind() : function (n) { for (var e = 1; e < arguments.length; e++) { var t = arguments[e]; for (var r in t) ({}).hasOwnProperty.call(t, r) && (n[r] = t[r]); } return n; }, _extends.apply(null, arguments); }
const SUN = '#E9B366';

/* The live window onto the sun: sky, shaft, disc, ground, gnomon, shadow.
   The shadow length is the real shadow ratio, so the Asr madhab setting is
   visible rather than buried in preferences. Nothing here is decorative. */
function Aperture({
  size = 300,
  altitude = 20,
  rising = true,
  shadowRatio = 1.4,
  dayFraction = 0.5,
  phase = '',
  meta = '',
  scrubHint,
  style,
  ...rest
}) {
  const glow = Math.max(0, Math.min(1, (altitude + 6) / 26));
  const arc = altitude / 60;
  const y = arc >= 0 ? arc * size * 0.4 : Math.max(-0.42, arc) * size * 0.33;
  const xf = dayFraction;
  const gn = size * 0.18;
  const len = Math.min(size * 0.79, gn * (isFinite(shadowRatio) ? shadowRatio : 99));
  const sw = Math.min(size * 0.44, len * 0.55);
  const L = {
    position: 'absolute',
    transition: 'all var(--pn-dur-sun) linear'
  };
  return /*#__PURE__*/React.createElement("div", _extends({
    style: {
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      gap: 18,
      ...style
    }
  }, rest), /*#__PURE__*/React.createElement("div", {
    style: {
      position: 'relative',
      width: size,
      height: size,
      borderRadius: '50%',
      overflow: 'hidden',
      background: '#0C1216',
      boxShadow: '0 0 0 12px var(--pn-page), 0 0 90px rgba(233,179,102,.10)',
      cursor: 'grab',
      touchAction: 'none'
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      ...L,
      inset: 0,
      background: __ds_scope.skyGradient(altitude, rising)
    }
  }), /*#__PURE__*/React.createElement("div", {
    style: {
      ...L,
      left: '50%',
      top: '8%',
      width: size * 0.46,
      height: '150%',
      marginLeft: -size * 0.23,
      transformOrigin: '50% 0',
      transform: 'rotate(' + (xf - 0.5) * 62 + 'deg)',
      background: 'linear-gradient(180deg,' + SUN + (glow > 0.35 ? '2E' : '0F') + ',transparent 72%)',
      filter: 'blur(9px)',
      opacity: glow
    }
  }), /*#__PURE__*/React.createElement("div", {
    style: {
      ...L,
      left: Math.max(-6, Math.min(106, xf * 100)) + '%',
      bottom: 'calc(28% + ' + y + 'px)',
      width: 44,
      height: 44,
      marginLeft: -27,
      borderRadius: '50%',
      background: 'radial-gradient(circle at 50% 42%,#FFF7E6,' + SUN + ' 58%,' + SUN + '00 78%)',
      boxShadow: '0 0 ' + (40 + glow * 90) + 'px ' + (18 + glow * 40) + 'px ' + SUN + (glow > 0.5 ? '4D' : '26')
    }
  }), /*#__PURE__*/React.createElement("div", {
    style: {
      ...L,
      left: 0,
      right: 0,
      bottom: 0,
      height: '28%',
      background: 'linear-gradient(180deg,rgba(' + (56 + glow * 90 | 0) + ',' + (46 + glow * 74 | 0) + ',' + (36 + glow * 52 | 0) + ',' + (0.5 + glow * 0.45) + '),#0A1014 78%), linear-gradient(180deg,#141C20,#070C10)',
      borderTop: '1px solid ' + SUN + (glow > 0.4 ? '66' : '1A')
    }
  }), /*#__PURE__*/React.createElement("div", {
    style: {
      ...L,
      left: '50%',
      bottom: 'calc(28% - 3px)',
      height: 6,
      width: sw,
      borderRadius: 3,
      background: 'linear-gradient(' + (rising ? 90 : 270) + 'deg,rgba(6,9,12,' + (0.72 + glow * 0.24) + '),rgba(6,9,12,0))',
      marginLeft: rising ? 0 : -sw,
      opacity: glow > 0.1 ? 1 : 0
    }
  }), /*#__PURE__*/React.createElement("div", {
    style: {
      ...L,
      left: '50%',
      bottom: '27%',
      width: 4,
      height: gn,
      marginLeft: -2,
      background: 'linear-gradient(180deg,#5C7A66,#2C4238)',
      filter: 'brightness(' + (0.55 + glow * 0.75) + ')'
    }
  })), /*#__PURE__*/React.createElement("div", {
    style: {
      textAlign: 'center',
      display: 'grid',
      gap: 6
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      fontFamily: 'var(--pn-display)',
      fontSize: 'var(--pn-size-ap)',
      color: 'var(--pn-ink-2)'
    }
  }, phase), /*#__PURE__*/React.createElement("div", {
    style: {
      fontSize: 'var(--pn-size-label)',
      letterSpacing: 'var(--pn-track-meta)',
      textTransform: 'uppercase',
      color: 'var(--pn-label)'
    }
  }, meta), scrubHint && /*#__PURE__*/React.createElement("div", {
    style: {
      fontSize: 'var(--pn-size-label)',
      letterSpacing: '.18em',
      textTransform: 'uppercase',
      color: 'var(--pn-faint)'
    }
  }, scrubHint)));
}
Object.assign(__ds_scope, { Aperture, fmtMinutes: __ds_scope.fmtMinutes });
})(); } catch (e) { __ds_ns.__errors.push({ path: "components/prayer/Aperture.jsx", error: String((e && e.message) || e) }); }

// components/prayer/PrayerFlower.jsx
try { (() => {
function _extends() { return _extends = Object.assign ? Object.assign.bind() : function (n) { for (var e = 1; e < arguments.length; e++) { var t = arguments[e]; for (var r in t) ({}).hasOwnProperty.call(t, r) && (n[r] = t[r]); } return n; }, _extends.apply(null, arguments); }
/* The day, as one flower: corona, mark, and the five prayer names on their own
   petal tips. The corona and disc follow the sun (linear 600ms); the petals
   answer the person (eased 760ms). Nothing here is decorative. */
function PrayerFlower({
  size = 300,
  noted = [false, false, false, false, false],
  altitude = 20,
  night = false,
  afternoon = false,
  labels = true,
  openIndex = -1,
  style,
  ...rest
}) {
  const open = Array.isArray(noted) ? noted : __ds_scope.PRAYER_NAMES.map((_, i) => i < noted);
  const lift = Math.max(0, Math.min(1, (altitude + 8) / 70));
  const fill = night ? __ds_scope.NIGHT_DISC : __ds_scope.solarColour(altitude, afternoon);
  const coronaSize = Math.round((140 + lift * 150) * (size / 300));
  const R = Math.round(27.6 * (size / 64) + 16);
  return /*#__PURE__*/React.createElement("div", _extends({
    style: {
      position: 'relative',
      width: size,
      height: size,
      display: 'grid',
      placeItems: 'center',
      ...style
    }
  }, rest), /*#__PURE__*/React.createElement("div", {
    style: {
      position: 'absolute',
      width: coronaSize,
      height: coronaSize,
      borderRadius: '50%',
      background: 'radial-gradient(circle, ' + (night ? 'rgba(154,166,174,.14)' : fill.replace('rgb(', 'rgba(').replace(')', ', 0.20)')) + ' 0%, transparent 66%)',
      opacity: 0.3 + lift * 0.6,
      pointerEvents: 'none',
      transition: 'all var(--pn-dur-sun) linear'
    }
  }), /*#__PURE__*/React.createElement(__ds_scope.GulMark, {
    size: size,
    noted: open,
    openIndex: openIndex,
    discColor: fill,
    discRadius: night ? 7.4 : 7.4 + lift * 3.4,
    glow: night ? 5 : 3 + lift * 7,
    style: {
      position: 'relative'
    }
  }), labels && /*#__PURE__*/React.createElement("div", {
    style: {
      position: 'absolute',
      top: '50%',
      left: '50%',
      transform: 'translate(-50%, -50%)',
      pointerEvents: 'none'
    }
  }, __ds_scope.PRAYER_NAMES.map((n, i) => {
    const a = (i * 72 - 90) * Math.PI / 180;
    return /*#__PURE__*/React.createElement("div", {
      key: n,
      style: {
        position: 'absolute',
        transform: 'translate(-50%, -50%)',
        left: Math.round(Math.cos(a) * R),
        top: Math.round(Math.sin(a) * R),
        fontSize: 'var(--pn-size-tip)',
        letterSpacing: 'var(--pn-track-tip)',
        textTransform: 'uppercase',
        whiteSpace: 'nowrap',
        color: open[i] ? '#E2E8E2' : '#8C9A93',
        transition: 'color var(--pn-dur-grow) var(--pn-ease)'
      }
    }, n);
  })));
}
Object.assign(__ds_scope, { PrayerFlower });
})(); } catch (e) { __ds_ns.__errors.push({ path: "components/prayer/PrayerFlower.jsx", error: String((e && e.message) || e) }); }

// components/prayer/SunDisc.jsx
try { (() => {
function _extends() { return _extends = Object.assign ? Object.assign.bind() : function (n) { for (var e = 1; e < arguments.length; e++) { var t = arguments[e]; for (var r in t) ({}).hasOwnProperty.call(t, r) && (n[r] = t[r]); } return n; }, _extends.apply(null, arguments); }
/* The sun, as a disc. Radius, colour and glow all follow real altitude and all
   transition LINEARLY at 600ms — the sun does not ease for anybody. */
function SunDisc({
  size = 26,
  altitude = 20,
  night = false,
  afternoon = false,
  style,
  ...rest
}) {
  const lift = Math.max(0, Math.min(1, (altitude + 8) / 70));
  const r = night ? 7.4 : 7.4 + lift * 3.4;
  const fill = night ? __ds_scope.NIGHT_DISC : __ds_scope.solarColour(altitude, afternoon);
  return /*#__PURE__*/React.createElement("svg", _extends({
    viewBox: "-30 -30 60 60",
    width: size,
    height: size,
    role: "img",
    "aria-label": "Sun position",
    style: style
  }, rest), /*#__PURE__*/React.createElement("circle", {
    cx: "0",
    cy: "0",
    r: r.toFixed(1),
    fill: fill,
    style: {
      transition: 'all var(--pn-dur-sun) linear'
    }
  }));
}
Object.assign(__ds_scope, { SunDisc });
})(); } catch (e) { __ds_ns.__errors.push({ path: "components/prayer/SunDisc.jsx", error: String((e && e.message) || e) }); }

// components/prayer/TimetableRow.jsx
try { (() => {
function _extends() { return _extends = Object.assign ? Object.assign.bind() : function (n) { for (var e = 1; e < arguments.length; e++) { var t = arguments[e]; for (var r in t) ({}).hasOwnProperty.call(t, r) && (n[r] = t[r]); } return n; }, _extends.apply(null, arguments); }
/* One prayer window. `info` rows (Sunrise) are shown because they explain the
   day, and cannot be marked — sunrise is not a prayer. */
function TimetableRow({
  name,
  note,
  time,
  altitude = 0,
  night = false,
  noted = false,
  now = false,
  info = false,
  disabled = false,
  onToggle,
  style,
  ...rest
}) {
  return /*#__PURE__*/React.createElement("div", _extends({
    style: {
      display: 'flex',
      alignItems: 'center',
      gap: 12,
      padding: '14px 0',
      borderBottom: '1px solid #16201C',
      ...(now ? {
        borderLeft: '2px solid var(--pn-leaf)',
        paddingLeft: 12,
        marginLeft: -14
      } : null),
      ...style
    }
  }, rest), /*#__PURE__*/React.createElement("div", {
    style: {
      flex: 'none',
      width: 30,
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center'
    }
  }, /*#__PURE__*/React.createElement(__ds_scope.SunDisc, {
    size: 26,
    altitude: altitude,
    night: night
  })), /*#__PURE__*/React.createElement("div", {
    style: {
      flex: 1,
      display: 'flex',
      flexDirection: 'column',
      gap: 2,
      minWidth: 0
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      fontFamily: 'var(--pn-display)',
      fontSize: info ? 16 : 'var(--pn-size-row)',
      color: info ? 'var(--pn-muted)' : 'var(--pn-ink-2)'
    }
  }, name), note && /*#__PURE__*/React.createElement("div", {
    style: {
      fontSize: 12,
      lineHeight: 1.4,
      color: '#7F8C85'
    }
  }, note)), /*#__PURE__*/React.createElement("div", {
    style: {
      fontSize: 14,
      whiteSpace: 'nowrap',
      color: info ? 'var(--pn-muted)' : 'var(--pn-ink-2)'
    }
  }, time), !info && /*#__PURE__*/React.createElement("button", {
    type: "button",
    disabled: disabled,
    onClick: disabled ? undefined : onToggle,
    style: {
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      gap: 2,
      padding: '9px 11px',
      minWidth: 74,
      minHeight: 44,
      borderRadius: 'var(--pn-r-mark)',
      border: '1px solid ' + (noted ? 'var(--pn-on-line)' : 'var(--pn-pill-line)'),
      background: noted ? 'var(--pn-on-tint-soft)' : 'transparent',
      color: noted ? 'var(--pn-on-text)' : 'var(--pn-pill-text)',
      fontSize: 12,
      fontFamily: 'inherit',
      cursor: disabled ? 'default' : 'pointer',
      opacity: disabled ? 0.45 : 1,
      transition: 'all var(--pn-dur-tap) var(--pn-ease)'
    }
  }, /*#__PURE__*/React.createElement("span", {
    style: {
      fontSize: 10,
      color: noted ? 'var(--pn-leaf)' : 'var(--pn-faint)'
    }
  }, noted ? '●' : '○'), /*#__PURE__*/React.createElement("span", {
    style: {
      fontSize: 12,
      whiteSpace: 'nowrap'
    }
  }, noted ? 'Prayed' : 'Not marked')));
}
Object.assign(__ds_scope, { TimetableRow });
})(); } catch (e) { __ds_ns.__errors.push({ path: "components/prayer/TimetableRow.jsx", error: String((e && e.message) || e) }); }

// components/surfaces/Card.jsx
try { (() => {
function _extends() { return _extends = Object.assign ? Object.assign.bind() : function (n) { for (var e = 1; e < arguments.length; e++) { var t = arguments[e]; for (var r in t) ({}).hasOwnProperty.call(t, r) && (n[r] = t[r]); } return n; }, _extends.apply(null, arguments); }
/* The recessed card: #0E1513 on #05080A with a single hairline. No shadow —
   the only shadowed surface in Gul is a floating one (search, aperture rim). */
function Card({
  title,
  meta = [],
  radius = 'var(--pn-r-place)',
  children,
  style,
  ...rest
}) {
  return /*#__PURE__*/React.createElement("div", _extends({
    style: {
      padding: 17,
      background: 'var(--pn-card)',
      border: '1px solid var(--pn-line)',
      borderRadius: radius,
      display: 'flex',
      flexDirection: 'column',
      gap: 3,
      ...style
    }
  }, rest), title && /*#__PURE__*/React.createElement("div", {
    style: {
      fontSize: 15.5,
      color: 'var(--pn-ink-2)'
    }
  }, title), meta.map((m, i) => /*#__PURE__*/React.createElement("div", {
    key: i,
    style: {
      fontSize: 13,
      color: 'var(--pn-muted)'
    }
  }, m)), children);
}
Object.assign(__ds_scope, { Card });
})(); } catch (e) { __ds_ns.__errors.push({ path: "components/surfaces/Card.jsx", error: String((e && e.message) || e) }); }

// components/surfaces/InfoCard.jsx
try { (() => {
function _extends() { return _extends = Object.assign ? Object.assign.bind() : function (n) { for (var e = 1; e < arguments.length; e++) { var t = arguments[e]; for (var r in t) ({}).hasOwnProperty.call(t, r) && (n[r] = t[r]); } return n; }, _extends.apply(null, arguments); }
/* The italic i. Gul uses it to say what the product will NOT do — never to
   upsell, never to warn. */
function InfoCard({
  children,
  style,
  ...rest
}) {
  return /*#__PURE__*/React.createElement("div", _extends({
    style: {
      display: 'flex',
      gap: 11,
      alignItems: 'flex-start',
      padding: '14px 15px',
      background: 'var(--pn-card)',
      border: '1px solid var(--pn-line)',
      borderRadius: 'var(--pn-r-well)',
      fontSize: 13,
      lineHeight: 1.5,
      color: 'var(--pn-ink-3)',
      ...style
    }
  }, rest), /*#__PURE__*/React.createElement("span", {
    style: {
      flex: 'none',
      width: 20,
      height: 20,
      borderRadius: '50%',
      border: '1px solid #4A5A52',
      color: 'var(--pn-muted)',
      fontSize: 11.5,
      fontStyle: 'italic',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center'
    }
  }, "i"), /*#__PURE__*/React.createElement("span", null, children));
}
Object.assign(__ds_scope, { InfoCard });
})(); } catch (e) { __ds_ns.__errors.push({ path: "components/surfaces/InfoCard.jsx", error: String((e && e.message) || e) }); }

// components/surfaces/Notice.jsx
try { (() => {
function _extends() { return _extends = Object.assign ? Object.assign.bind() : function (n) { for (var e = 1; e < arguments.length; e++) { var t = arguments[e]; for (var r in t) ({}).hasOwnProperty.call(t, r) && (n[r] = t[r]); } return n; }, _extends.apply(null, arguments); }
/* Earth, not red. Gul has no error colour: the only thing that ever needs a
   coloured notice is the app admitting it has estimated something. */
function Notice({
  children,
  style,
  ...rest
}) {
  return /*#__PURE__*/React.createElement("p", _extends({
    style: {
      margin: '4px 0 0',
      maxWidth: '46ch',
      fontSize: 13,
      lineHeight: 1.55,
      color: 'var(--pn-wilt-text)',
      padding: '12px 14px',
      border: '1px solid var(--pn-wilt-line)',
      borderRadius: 'var(--pn-r-well)',
      background: 'rgba(74,58,49,.25)',
      ...style
    }
  }, rest), children);
}
Object.assign(__ds_scope, { Notice });
})(); } catch (e) { __ds_ns.__errors.push({ path: "components/surfaces/Notice.jsx", error: String((e && e.message) || e) }); }

// ui_kits/gul-app/App.jsx
try { (() => {
const {
  Nav,
  Footer,
  Verse,
  AuthModal
} = window.GulDesignSystem_4d3540;
window.gulFmt = function (m) {
  const t = (Math.round(m) % 1440 + 1440) % 1440;
  const h = Math.floor(t / 60),
    mm = t % 60;
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return h12 + ':' + String(mm).padStart(2, '0') + ' ' + (h < 12 ? 'am' : 'pm');
};
const ORDER = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'];
function GulApp() {
  const data = window.GUL_DATA;
  const [view, setView] = React.useState('Today');
  const [noted, setNoted] = React.useState({
    fajr: true,
    dhuhr: true,
    asr: false,
    maghrib: false,
    isha: false
  });
  const [openIndex, setOpenIndex] = React.useState(-1);
  const [auth, setAuth] = React.useState(false);
  const [account, setAccount] = React.useState('');
  const [place, setPlace] = React.useState(data.place.name);
  const [method, setMethod] = React.useState('MWL');
  const [asr, setAsr] = React.useState('1');
  const [hl, setHl] = React.useState('middleOfNight');
  function toggle(key) {
    setNoted(n => {
      const next = {
        ...n,
        [key]: !n[key]
      };
      if (!n[key]) {
        setOpenIndex(ORDER.indexOf(key));
        setTimeout(() => setOpenIndex(-1), 800);
      }
      return next;
    });
  }
  const notedCount = ORDER.filter(k => noted[k]).length;
  return /*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement(Nav, {
    active: view,
    account: account,
    onNavigate: setView,
    onAccount: () => account ? setAccount('') : setAuth(true)
  }), view === 'Today' && /*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement(TodayScreen, {
    data: data,
    noted: noted,
    toggle: toggle,
    openIndex: openIndex
  }), /*#__PURE__*/React.createElement(Verse, {
    translation: "\u201CAnd they who carefully maintain their prayers \u2014 those are the inheritors, who will inherit Paradise.\u201D",
    reference: "Al-Mu\u2019min\u016Bn 23:9\u201311"
  })), view === 'Timetable' && /*#__PURE__*/React.createElement(TimetableScreen, {
    data: data,
    noted: noted,
    toggle: toggle
  }), view === 'History' && /*#__PURE__*/React.createElement(HistoryScreen, {
    data: data,
    notedToday: notedCount
  }), view === 'Settings' && /*#__PURE__*/React.createElement(SettingsScreen, {
    data: data,
    account: account,
    onAccount: () => account ? setAccount('') : setAuth(true),
    place: place,
    setPlace: setPlace,
    method: method,
    setMethod: setMethod,
    asr: asr,
    setAsr: setAsr,
    hl: hl,
    setHl: setHl
  }), /*#__PURE__*/React.createElement(Footer, null), /*#__PURE__*/React.createElement(AuthModal, {
    open: auth,
    onClose: () => setAuth(false),
    onSignIn: () => {
      setAccount('owner');
      setAuth(false);
    },
    onSignUp: () => {
      setAccount('owner');
      setAuth(false);
    }
  }));
}
ReactDOM.createRoot(document.getElementById('root')).render(/*#__PURE__*/React.createElement(GulApp, null));
})(); } catch (e) { __ds_ns.__errors.push({ path: "ui_kits/gul-app/App.jsx", error: String((e && e.message) || e) }); }

// ui_kits/gul-app/HistoryScreen.jsx
try { (() => {
const {
  MonthGrid,
  InfoCard,
  Button
} = window.GulDesignSystem_4d3540;
function HistoryScreen({
  data,
  notedToday
}) {
  const month = data.month.map((n, i) => ({
    day: i + 1,
    noted: i === data.todayIndex ? notedToday : n,
    future: i > data.todayIndex
  }));
  return /*#__PURE__*/React.createElement("section", {
    className: "sheet"
  }, /*#__PURE__*/React.createElement("div", {
    className: "sheet-head"
  }, /*#__PURE__*/React.createElement("h2", null, "History"), /*#__PURE__*/React.createElement("div", {
    className: "sheet-sub"
  }, "Your own records. Only you can see this \u2014 notes stay on this device unless you sign in to sync them.")), /*#__PURE__*/React.createElement(InfoCard, null, "Each day is the flower you grew that day. There are no perfect days here and no failed ones."), /*#__PURE__*/React.createElement("div", {
    className: "month-bar",
    style: {
      marginTop: 8
    }
  }, /*#__PURE__*/React.createElement("div", {
    className: "month-title"
  }, data.monthTitle), /*#__PURE__*/React.createElement("div", {
    className: "day-nav"
  }, /*#__PURE__*/React.createElement(Button, {
    variant: "nav",
    style: {
      padding: '8px 14px',
      minHeight: 40
    }
  }, "\u2039"), /*#__PURE__*/React.createElement(Button, {
    variant: "nav",
    style: {
      padding: '8px 14px',
      minHeight: 40
    }
  }, "\u203A"))), /*#__PURE__*/React.createElement(MonthGrid, {
    days: month,
    leadingBlanks: data.leadingBlanks,
    todayIndex: data.todayIndex
  }), /*#__PURE__*/React.createElement("p", {
    className: "quiet"
  }, "A day with four petals is a day you noted four prayers. Nothing is added up, ranked, or compared \u2014 the calendar is the record and the record is the reward."));
}
Object.assign(window, {
  HistoryScreen
});
})(); } catch (e) { __ds_ns.__errors.push({ path: "ui_kits/gul-app/HistoryScreen.jsx", error: String((e && e.message) || e) }); }

// ui_kits/gul-app/SettingsScreen.jsx
try { (() => {
const {
  Card,
  InfoCard,
  Chip,
  Button,
  TextInput,
  MethodOption,
  SearchResult,
  SegmentedToggle
} = window.GulDesignSystem_4d3540;
function SettingsScreen({
  data,
  account,
  onAccount,
  place,
  setPlace,
  method,
  setMethod,
  asr,
  setAsr,
  hl,
  setHl
}) {
  const [query, setQuery] = React.useState('');
  const hits = query.length > 1 ? data.gazetteer.filter(c => c.name.toLowerCase().startsWith(query.toLowerCase())) : [];
  return /*#__PURE__*/React.createElement("section", {
    className: "sheet"
  }, /*#__PURE__*/React.createElement("div", {
    className: "sheet-head"
  }, /*#__PURE__*/React.createElement("h2", null, "Settings")), /*#__PURE__*/React.createElement("h3", null, "Account"), /*#__PURE__*/React.createElement(Card, {
    title: account ? '✓ ' + account : 'Local only',
    meta: [account ? 'Signed in — your notes and settings sync to the cloud and across your devices.' : 'Your notes live on this device. Create an account to keep them safe and see them on any device.'],
    style: {
      marginBottom: 12
    }
  }, /*#__PURE__*/React.createElement("div", {
    className: "account-actions"
  }, /*#__PURE__*/React.createElement(Button, {
    variant: "outline",
    onClick: onAccount
  }, account ? 'Sign out' : 'Sign in or create an account'))), /*#__PURE__*/React.createElement("h3", null, "Place"), /*#__PURE__*/React.createElement(Card, {
    title: '✓ ' + place,
    meta: [data.place.lat.toFixed(4) + ', ' + data.place.lon.toFixed(4) + ' · ' + data.place.tz.replace('_', ' '), 'Qibla ' + data.place.qibla.toFixed(1) + '° ' + data.place.compass],
    style: {
      marginBottom: 12
    }
  }), /*#__PURE__*/React.createElement("div", {
    className: "search-wrap"
  }, /*#__PURE__*/React.createElement(TextInput, {
    variant: "search",
    value: query,
    onChange: e => setQuery(e.target.value),
    placeholder: "Search any city \u2014 Karachi, Toronto, Nairobi\u2026"
  }), hits.length > 0 && /*#__PURE__*/React.createElement("div", {
    className: "search-results show"
  }, hits.map(c => /*#__PURE__*/React.createElement(SearchResult, {
    key: c.name,
    name: c.name,
    tz: c.tz,
    onClick: () => {
      setPlace(c.name);
      setQuery('');
    }
  })))), /*#__PURE__*/React.createElement("div", {
    className: "city-row"
  }, data.cities.map(c => /*#__PURE__*/React.createElement(Chip, {
    key: c,
    label: c,
    on: c === place,
    onClick: () => setPlace(c)
  }))), /*#__PURE__*/React.createElement(Button, {
    variant: "outline"
  }, "Use my precise location"), /*#__PURE__*/React.createElement("h3", null, "Prayer settings"), /*#__PURE__*/React.createElement(InfoCard, null, "Gul does not give religious rulings and does not judge whether a prayer was valid. For questions of practice, ask a qualified scholar or your local imam."), /*#__PURE__*/React.createElement("div", {
    className: "field-label"
  }, "Calculation method"), /*#__PURE__*/React.createElement("div", {
    className: "method-list"
  }, data.methods.map(m => /*#__PURE__*/React.createElement(MethodOption, {
    key: m.id,
    name: m.name,
    note: m.note,
    on: m.id === method,
    onClick: () => setMethod(m.id)
  }))), /*#__PURE__*/React.createElement("div", {
    className: "field-label"
  }, "Asr"), /*#__PURE__*/React.createElement(SegmentedToggle, {
    value: asr,
    onChange: setAsr,
    options: [{
      value: '1',
      label: 'Standard'
    }, {
      value: '2',
      label: 'Ḥanafī'
    }]
  }), /*#__PURE__*/React.createElement("p", {
    className: "quiet"
  }, asr === '2' ? 'Ḥanafī: Asr begins when a shadow reaches twice its object.' : 'Standard: Asr begins when a shadow equals its object — Shāfiʿī, Mālikī, Ḥanbalī.'), /*#__PURE__*/React.createElement("div", {
    className: "field-label"
  }, "High latitudes \u2014 when twilight never comes"), /*#__PURE__*/React.createElement(SegmentedToggle, {
    value: hl,
    onChange: setHl,
    options: [{
      value: 'middleOfNight',
      label: 'Middle of night'
    }, {
      value: 'seventhOfNight',
      label: 'Seventh of night'
    }, {
      value: 'twilightAngle',
      label: 'Twilight angle'
    }]
  }), /*#__PURE__*/React.createElement("p", {
    className: "quiet"
  }, "In far-northern or far-southern summers the sun may never reach the Fajr or Isha angle. This rule estimates those two prayers for that day \u2014 Gul always tells you when it has."));
}
Object.assign(window, {
  SettingsScreen
});
})(); } catch (e) { __ds_ns.__errors.push({ path: "ui_kits/gul-app/SettingsScreen.jsx", error: String((e && e.message) || e) }); }

// ui_kits/gul-app/TimetableScreen.jsx
try { (() => {
const {
  TimetableRow,
  Button
} = window.GulDesignSystem_4d3540;
function TimetableScreen({
  data,
  noted,
  toggle
}) {
  const t = data.now;
  const ws = data.windows.filter(w => !w.info);
  const current = [...ws].reverse().find(w => t >= w.at);
  return /*#__PURE__*/React.createElement("section", {
    className: "sheet"
  }, /*#__PURE__*/React.createElement("div", {
    className: "sheet-head"
  }, /*#__PURE__*/React.createElement("h2", null, "Timetable"), /*#__PURE__*/React.createElement("div", {
    className: "day-nav"
  }, /*#__PURE__*/React.createElement(Button, {
    variant: "nav"
  }, "\u2039 Previous day"), /*#__PURE__*/React.createElement("span", {
    style: {
      color: 'var(--pn-label)',
      fontSize: 13,
      padding: '0 6px'
    }
  }, "Today"), /*#__PURE__*/React.createElement(Button, {
    variant: "nav"
  }, "Next day \u203A")), /*#__PURE__*/React.createElement("div", {
    className: "sheet-sub"
  }, data.gregorian, " \xB7 ", data.place.name, " \xB7 ", data.place.tz.replace('_', ' '))), /*#__PURE__*/React.createElement("div", {
    className: "rows"
  }, data.windows.map(w => /*#__PURE__*/React.createElement(TimetableRow, {
    key: w.key,
    name: w.name,
    note: w.note,
    time: window.gulFmt(w.at),
    altitude: w.alt,
    night: w.alt < -12,
    info: !!w.info,
    noted: !!noted[w.key],
    now: current && current.key === w.key,
    onToggle: () => toggle(w.key)
  }))), /*#__PURE__*/React.createElement("p", {
    className: "quiet"
  }, "These are your own notes. Gul cannot verify a prayer and does not treat this as a record of worship performed."));
}
Object.assign(window, {
  TimetableScreen
});
})(); } catch (e) { __ds_ns.__errors.push({ path: "ui_kits/gul-app/TimetableScreen.jsx", error: String((e && e.message) || e) }); }

// ui_kits/gul-app/TodayScreen.jsx
try { (() => {
const {
  PrayerFlower,
  Aperture,
  Pill,
  Button,
  Verse,
  Notice
} = window.GulDesignSystem_4d3540;
function TodayScreen({
  data,
  noted,
  toggle,
  openIndex
}) {
  const t = data.now;
  const ws = data.windows.filter(w => !w.info);
  const last = [...ws].reverse().find(w => t >= w.at) || ws[ws.length - 1];
  const next = ws.find(w => w.at > t) || {
    name: 'Fajr',
    at: ws[0].at + 1440
  };
  const until = next.at - t;
  const alt = 23.4;
  const rising = t < data.transit;
  const xf = 0.5 + (t - data.transit) / (2 * (data.sunset - data.transit));
  const isNoted = noted[last.key];
  return /*#__PURE__*/React.createElement("section", {
    className: "today"
  }, /*#__PURE__*/React.createElement("div", {
    className: "today-flower"
  }, /*#__PURE__*/React.createElement(PrayerFlower, {
    size: 300,
    noted: ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'].map(k => !!noted[k]),
    altitude: alt,
    openIndex: openIndex,
    style: {
      margin: '0 auto'
    }
  })), /*#__PURE__*/React.createElement("div", {
    className: "today-panel"
  }, /*#__PURE__*/React.createElement("div", {
    className: "date-line"
  }, /*#__PURE__*/React.createElement("span", null, data.gregorian), /*#__PURE__*/React.createElement("span", {
    className: "dot"
  }, "\xB7"), /*#__PURE__*/React.createElement("span", null, data.hijri)), /*#__PURE__*/React.createElement("button", {
    className: "place",
    type: "button"
  }, data.place.name, " \u203A"), /*#__PURE__*/React.createElement("div", {
    className: "now-block"
  }, /*#__PURE__*/React.createElement("div", {
    className: "kicker"
  }, "Now"), /*#__PURE__*/React.createElement("div", {
    className: "now-name"
  }, last.name), /*#__PURE__*/React.createElement("div", {
    className: "now-time"
  }, window.gulFmt(last.at)), /*#__PURE__*/React.createElement("div", {
    className: "next-label"
  }, next.name, " in ", Math.floor(until / 60), "h ", until % 60, "m"), /*#__PURE__*/React.createElement("div", {
    className: "qibla-line"
  }, "Qibla ", data.place.qibla.toFixed(0), "\xB0 ", data.place.compass, " from where you are")), /*#__PURE__*/React.createElement(Button, {
    variant: "primary",
    noted: isNoted,
    onClick: () => toggle(last.key)
  }, isNoted ? last.name + ' noted' : 'Note ' + last.name), /*#__PURE__*/React.createElement("div", {
    className: "pills"
  }, ws.map(w => /*#__PURE__*/React.createElement(Pill, {
    key: w.key,
    label: w.name,
    open: !!noted[w.key],
    onClick: () => toggle(w.key)
  }))), /*#__PURE__*/React.createElement("p", {
    className: "quiet"
  }, "A private reflection, not a score. Each prayer you note opens a petal. Nothing dims because of a prayer you did not mark."), /*#__PURE__*/React.createElement("p", {
    className: "sync-line"
  }, "Local only \u2014 sign in to sync")), /*#__PURE__*/React.createElement("div", {
    className: "today-aperture"
  }, /*#__PURE__*/React.createElement(Aperture, {
    size: 300,
    altitude: alt,
    rising: rising,
    shadowRatio: 1 / Math.tan(alt * Math.PI / 180),
    dayFraction: xf,
    phase: 'Asr — ' + ws[2].note,
    meta: window.gulFmt(t) + ' · +' + alt.toFixed(1) + '° · ' + next.name + ' at ' + window.gulFmt(next.at),
    scrubHint: "Drag the window to move through the day"
  })));
}
Object.assign(window, {
  TodayScreen
});
})(); } catch (e) { __ds_ns.__errors.push({ path: "ui_kits/gul-app/TodayScreen.jsx", error: String((e && e.message) || e) }); }

// ui_kits/gul-app/data.js
try { (() => {
/* Static stand-in for the app's solar engine. Real values, one place, one day:
   Detroit, 42.3314 / -83.0458, MWL, Standard Asr, late July.
   In production every one of these is computed on-device by solar.js. */
window.GUL_DATA = {
  place: {
    name: 'Detroit',
    lat: 42.3314,
    lon: -83.0458,
    tz: 'America/Detroit',
    qibla: 52.7,
    compass: 'NE'
  },
  gregorian: 'Sunday, 26 July 2026',
  hijri: '11 Safar 1448 AH',
  peakAlt: 66.5,
  now: 1080,
  /* 6:00 pm — the Asr window is open */
  transit: 824,
  sunset: 1264,
  windows: [{
    key: 'fajr',
    name: 'Fajr',
    note: 'first light to sunrise',
    at: 315,
    alt: -13.5
  }, {
    key: 'sunrise',
    name: 'Sunrise',
    note: 'Informational. Sunrise is not a prayer and is not marked.',
    at: 375,
    alt: -0.8,
    info: true
  }, {
    key: 'dhuhr',
    name: 'Dhuhr',
    note: 'the sun has passed its meridian',
    at: 824,
    alt: 66.5
  }, {
    key: 'asr',
    name: 'Asr',
    note: 'shadow equals the object',
    at: 1056,
    alt: 30.5
  }, {
    key: 'maghrib',
    name: 'Maghrib',
    note: 'the disc is gone',
    at: 1264,
    alt: -0.8
  }, {
    key: 'isha',
    name: 'Isha',
    note: 'the last red has left the sky',
    at: 1349,
    alt: -13.6
  }],
  cities: ['Detroit', 'Karachi', 'Toronto', 'London', 'Nairobi', 'Jakarta'],
  gazetteer: [{
    name: 'Karachi',
    tz: 'Asia/Karachi'
  }, {
    name: 'Kampala',
    tz: 'Africa/Kampala'
  }, {
    name: 'Kano',
    tz: 'Africa/Lagos'
  }, {
    name: 'Kuala Lumpur',
    tz: 'Asia/Kuala_Lumpur'
  }],
  methods: [{
    id: 'MWL',
    name: 'MWL',
    note: 'Europe, the Far East and much of the world. Fajr 18°, Isha 17°.'
  }, {
    id: 'ISNA',
    name: 'ISNA',
    note: 'North America, per the Fiqh Council. Fajr 15°, Isha 15°.'
  }, {
    id: 'EGYPT',
    name: 'Egypt',
    note: 'Egypt, Syria, Iraq, Lebanon, Malaysia. Fajr 19.5°, Isha 17.5°.'
  }, {
    id: 'MAKKAH',
    name: 'Umm al-Qura',
    note: 'Saudi Arabia. Fajr 18.5°, Isha 90 min after Maghrib (120 in Ramadan).'
  }, {
    id: 'KARACHI',
    name: 'Karachi',
    note: 'Pakistan and the subcontinent. Fajr 18°, Isha 18°.'
  }],
  /* One month of the garden. Nothing here is summed or ranked. */
  month: [5, 4, 5, 5, 3, 5, 4, 5, 5, 5, 2, 5, 4, 5, 5, 3, 5, 5, 4, 5, 5, 3, 5, 5, 5, 3, 0, 0, 0, 0, 0],
  monthTitle: 'July 2026',
  leadingBlanks: 2,
  /* 1 July 2026 is a Wednesday, Monday-first */
  todayIndex: 25
};
})(); } catch (e) { __ds_ns.__errors.push({ path: "ui_kits/gul-app/data.js", error: String((e && e.message) || e) }); }

__ds_ns.DOME_PATH = __ds_scope.DOME_PATH;

__ds_ns.PRAYER_NAMES = __ds_scope.PRAYER_NAMES;

__ds_ns.GulMark = __ds_scope.GulMark;

__ds_ns.Lockup = __ds_scope.Lockup;

__ds_ns.AuthModal = __ds_scope.AuthModal;

__ds_ns.Footer = __ds_scope.Footer;

__ds_ns.Nav = __ds_scope.Nav;

__ds_ns.Button = __ds_scope.Button;

__ds_ns.Chip = __ds_scope.Chip;

__ds_ns.Pill = __ds_scope.Pill;

__ds_ns.SegmentedToggle = __ds_scope.SegmentedToggle;

__ds_ns.MethodOption = __ds_scope.MethodOption;

__ds_ns.SearchResult = __ds_scope.SearchResult;

__ds_ns.TextInput = __ds_scope.TextInput;

__ds_ns.Aperture = __ds_scope.Aperture;

__ds_ns.MonthGrid = __ds_scope.MonthGrid;

__ds_ns.PrayerFlower = __ds_scope.PrayerFlower;

__ds_ns.SunDisc = __ds_scope.SunDisc;

__ds_ns.TimetableRow = __ds_scope.TimetableRow;

__ds_ns.Verse = __ds_scope.Verse;

__ds_ns.RAMP = __ds_scope.RAMP;

__ds_ns.NIGHT_DISC = __ds_scope.NIGHT_DISC;

__ds_ns.Card = __ds_scope.Card;

__ds_ns.InfoCard = __ds_scope.InfoCard;

__ds_ns.Notice = __ds_scope.Notice;

})();
