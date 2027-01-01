import { type InputHTMLAttributes, type CSSProperties, useState } from 'react';

// Every box for a password, passphrase or secret key: dots, with Show / Hide at its right end so people can see what they type. Used exactly like
// <input>. A box that is not a password (type other than "password") is drawn as a plain input.
const OUTER = ['flex', 'flexGrow', 'width', 'minWidth', 'maxWidth', 'margin', 'marginTop', 'marginBottom', 'marginLeft', 'marginRight'] as const;

export default function PasswordInput({ style, type = 'password', disabled, ...rest }: InputHTMLAttributes<HTMLInputElement>) {
  const [shown, setShown] = useState(false);
  if (type !== 'password') return <input type={type} style={style} disabled={disabled} {...rest} />;
  const outer: CSSProperties = { position: 'relative', display: 'block' };
  const inner: CSSProperties = { ...style };
  for (const k of OUTER) if (inner[k] !== undefined) { (outer as any)[k] = inner[k]; delete inner[k]; }
  return (
    <span style={outer}>
      <input {...rest} disabled={disabled} type={shown ? 'text' : 'password'} spellCheck={false} autoCapitalize="none" style={{ ...inner, width: '100%', margin: 0, paddingRight: 62, boxSizing: 'border-box' }} />
      <button type="button" disabled={disabled} aria-pressed={shown} aria-label={shown ? 'Hide what I type' : 'Show what I type'} onMouseDown={(e) => e.preventDefault()} onClick={() => setShown(!shown)}
        style={{ position: 'absolute', right: 4, top: 0, bottom: 0, margin: 'auto 0', height: 28, padding: '0 9px', border: 0, borderRadius: 6, background: 'transparent', boxShadow: 'none', color: 'var(--purple)', font: 'inherit', fontSize: 13, fontWeight: 600, cursor: 'pointer', transform: 'none' }}>
        {shown ? 'Hide' : 'Show'}
      </button>
    </span>
  );
}
