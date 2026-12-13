import { useRef, useState } from 'react';
const SKIN = ['#f6d3b3', '#e8b48a', '#c98d5e', '#9c6440', '#6e4428', '#ffe0c2'];

export const AVATARS = [
  { name: 'Viper', bg: 350, skin: 1, hair: 'slick', hc: '#15110f', acc: ['shades'], suit: '#141518', tie: '#c8232f' },
  { name: 'Ghost', bg: 215, skin: 0, hair: 'none', acc: ['balaclava'], suit: '#1b1f26', tie: '#2a2f38' },
  { name: 'Raven', bg: 275, skin: 2, hair: 'long', hc: '#120d12', acc: ['earpiece'], suit: '#1a1420', tie: '#6b35b8', lips: true },
  { name: 'Fox', bg: 24, skin: 0, hair: 'long', hc: '#c4541c', acc: ['beret'], hat: '#9b1726', suit: '#2a1a14', tie: '#e2662a', lips: true },
  { name: 'Maverick', bg: 205, skin: 1, hair: 'short', hc: '#5a3a22', acc: ['aviators', 'headset'], suit: '#2d3a2a', tie: '#596b49' },
  { name: 'Shadow', bg: 175, skin: 4, hair: 'none', acc: ['shades', 'beard'], hc: '#1a1210', suit: '#0f1414', tie: '#0f1414' },
  { name: 'Cobra', bg: 140, skin: 3, hair: 'mohawk', hc: '#2fbf5a', acc: ['scar'], suit: '#161c18', tie: '#1f8f4a' },
  { name: 'Jinx', bg: 320, skin: 0, hair: 'curly', hc: '#ff5fa8', acc: ['eyepatch'], suit: '#26121e', tie: '#ff5fa8', lips: true },
  { name: 'Ace', bg: 42, skin: 2, hair: 'short', hc: '#2a1c12', acc: ['fedora', 'mustache'], hat: '#2b2622', suit: '#1e1a16', tie: '#d9a63a' },
  { name: 'Nova', bg: 188, skin: 3, hair: 'bun', hc: '#1c1210', acc: ['headset'], suit: '#11232a', tie: '#2bb3c9', lips: true },
  { name: 'Blaze', bg: 8, skin: 1, hair: 'none', acc: ['beanie', 'bandana'], hat: '#c8232f', mask: '#1d1d1f', suit: '#201416', tie: '#201416' },
  { name: 'Hawk', bg: 228, skin: 5, hair: 'short', hc: '#b9bcc4', acc: ['monocle', 'mustache'], suit: '#151a2b', tie: '#c9a54a' },
];

const has = (a, k) => a.acc.includes(k);

function Hair({ a, back }) {
  const c = a.hc;
  if (back) {
    if (a.hair === 'long') return <path d="M29 44 C27 18 73 18 71 44 L74 76 C64 80 36 80 26 76 Z" fill={c} />;
    return null;
  }
  switch (a.hair) {
    case 'slick': return <path d="M32 43 C29 21 70 17 68 41 C63 31 50 27 40 31 C36 33 34 37 32 43 Z" fill={c} />;
    case 'short': return <path d="M33 41 C32 22 68 22 67 41 C65 33 59 28 50 28 C41 28 35 33 33 41 Z" fill={c} />;
    case 'long': return <path d="M32 46 C30 22 70 22 68 46 C66 34 58 29 48 30 C42 34 38 38 32 46 Z" fill={c} />;
    case 'bun': return <g fill={c}><circle cx="50" cy="20" r="7.5" /><path d="M33 41 C32 22 68 22 67 41 C64 32 57 28 50 28 C43 28 36 32 33 41 Z" /></g>;
    case 'mohawk': return <g fill={c}><path d="M45 33 L47 14 L50 19 L53 13 L55 33 Z" /><path d="M35 38 C36 30 64 30 65 38 C60 34 40 34 35 38 Z" opacity="0.35" /></g>;
    case 'curly': return <g fill={c}>{[[36, 34, 7], [42, 27, 7], [50, 24, 8], [58, 27, 7], [64, 34, 7], [33, 42, 5], [67, 42, 5]].map(([x, y, r]) => <circle key={x + '' + y} cx={x} cy={y} r={r} />)}</g>;
    default: return null;
  }
}

function Face({ a }) {
  const shaded = has(a, 'shades') || has(a, 'aviators');
  return (
    <g>
      {!shaded && (
        <g fill="#1a1412">
          {!has(a, 'eyepatch') && <ellipse cx="43" cy="45" rx="2" ry="2.4" />}
          <ellipse cx="57" cy="45" rx="2" ry="2.4" />
          <path d="M39 39.5 L46 38.5" stroke="#1a1412" strokeWidth="1.6" strokeLinecap="round" />
          <path d="M54 38.5 L61 39.5" stroke="#1a1412" strokeWidth="1.6" strokeLinecap="round" />
        </g>
      )}
      {!has(a, 'bandana') && <path d="M45 56 Q50 59 55 55.5" stroke={a.lips ? '#a3263a' : '#5a2c22'} strokeWidth={a.lips ? 2.2 : 1.6} fill="none" strokeLinecap="round" />}
      {has(a, 'shades') && (
        <g>
          <path d="M35 42 h12 l-1 6 q-1 3 -5 3 h-1 q-4 0 -5 -3 Z M53 42 h12 l-1 6 q-1 3 -5 3 h-1 q-4 0 -5 -3 Z" fill="#0b0b0d" />
          <path d="M47 43 h6" stroke="#0b0b0d" strokeWidth="2" />
          <path d="M37 43.5 l4 0 M55 43.5 l4 0" stroke="#fff" strokeOpacity="0.5" strokeWidth="1.2" strokeLinecap="round" />
        </g>
      )}
      {has(a, 'aviators') && (
        <g>
          <path d="M35 41 h12 q0 9 -6 9 q-6 0 -6 -9 Z M53 41 h12 q0 9 -6 9 q-6 0 -6 -9 Z" fill="#c98a2a" fillOpacity="0.85" stroke="#d9c38a" strokeWidth="1" />
          <path d="M47 42 q3 -2 6 0" stroke="#d9c38a" strokeWidth="1.2" fill="none" />
          <path d="M37 43 l3 3" stroke="#fff" strokeOpacity="0.6" strokeWidth="1.2" strokeLinecap="round" />
        </g>
      )}
      {has(a, 'eyepatch') && <g><path d="M33 36 L66 49" stroke="#111" strokeWidth="1.6" /><ellipse cx="43" cy="45" rx="5" ry="4.5" fill="#111" /></g>}
      {has(a, 'monocle') && <g><circle cx="57" cy="45" r="5" fill="#cfe6ff" fillOpacity="0.2" stroke="#d9b24a" strokeWidth="1.5" /><path d="M62 47 Q66 58 63 68" stroke="#d9b24a" strokeWidth="0.9" fill="none" /></g>}
      {has(a, 'scar') && <path d="M58 49 L64 56 M59.5 51.5 l2 -1.5 M61.5 54 l2 -1.5" stroke="#b2334a" strokeWidth="1.3" strokeLinecap="round" />}
      {has(a, 'mustache') && <path d="M42 53.5 Q46 50 50 52.5 Q54 50 58 53.5 Q54 55 50 53.8 Q46 55 42 53.5 Z" fill={a.hc} />}
      {has(a, 'beard') && <path d="M33 47 Q34 66 50 67 Q66 66 67 47 Q64 58 58 58 Q50 54 42 58 Q36 58 33 47 Z" fill={a.hc} />}
      {has(a, 'bandana') && <path d="M32 50 Q50 46 68 50 L66 60 Q58 70 50 70 Q42 70 34 60 Z" fill={a.mask} />}
    </g>
  );
}

function Hat({ a }) {
  if (has(a, 'fedora')) return (
    <g>
      <ellipse cx="50" cy="31" rx="29" ry="5.5" fill={a.hat} />
      <path d="M35 31 C35 13 65 13 65 31 Z" fill={a.hat} />
      <path d="M44 15 Q50 20 56 15" stroke="#000" strokeOpacity="0.35" strokeWidth="1.5" fill="none" />
      <rect x="35" y="26" width="30" height="4" fill="#111" />
    </g>
  );
  if (has(a, 'beanie')) return (
    <g>
      <path d="M32 38 C31 14 69 14 68 38 Z" fill={a.hat} />
      <rect x="31" y="33" width="38" height="7" rx="3" fill={a.hat} />
      <rect x="31" y="33" width="38" height="7" rx="3" fill="#000" opacity="0.18" />
      <circle cx="50" cy="15" r="4.5" fill="#f0e6dc" />
    </g>
  );
  if (has(a, 'beret')) return <g><ellipse cx="46" cy="27" rx="20" ry="7" transform="rotate(-12 46 27)" fill={a.hat} /><circle cx="44" cy="20" r="1.8" fill={a.hat} /></g>;
  return null;
}

export const MEMES = ['Enti?', 'Rage', 'Shook', 'Crying', 'Sorry', 'Shocked', 'Over Action', 'Side Eye', 'LOL', 'Mass', 'Smug', 'Poker Face'];

export function AvatarArt({ id }) {
  if (typeof id === 'string') return <img className="avatar-photo" src={id} alt="" draggable="false" />;
  const meme = id - AVATARS.length;
  if (meme >= 0 && meme < MEMES.length) return <img className="avatar-photo" src={`/memes/m${meme}.jpg`} alt="" draggable="false" />;
  const a = AVATARS[id];
  if (!a) return null;
  const skin = SKIN[a.skin];
  const gid = `av${id}`;
  return (
    <svg viewBox="0 0 100 100" className="avatar-art" aria-label={a.name}>
      <defs>
        <radialGradient id={`${gid}bg`} cx="35%" cy="28%" r="80%">
          <stop offset="0" stopColor={`hsl(${a.bg} 70% 58%)`} />
          <stop offset="0.75" stopColor={`hsl(${a.bg} 60% 26%)`} />
        </radialGradient>
        <radialGradient id={`${gid}sk`} cx="40%" cy="35%" r="70%">
          <stop offset="0" stopColor={skin} />
          <stop offset="1" stopColor={skin} stopOpacity="0.82" />
        </radialGradient>
        <clipPath id={`${gid}c`}><circle cx="50" cy="50" r="50" /></clipPath>
      </defs>
      <g clipPath={`url(#${gid}c)`}>
        <rect width="100" height="100" fill={`url(#${gid}bg)`} />
        <Hair a={a} back />
        <path d="M12 104 C14 80 31 71 50 71 C69 71 86 80 88 104 Z" fill={a.suit} />
        <path d="M41 71 L50 88 L59 71 Z" fill="#eef0f2" />
        <path d="M48.3 74 L51.7 74 L53.5 89 L50 93 L46.5 89 Z" fill={a.tie} />
        <path d="M30 76 L41 71 L47 90 Z M70 76 L59 71 L53 90 Z" fill="#000" opacity="0.25" />
        <rect x="44" y="60" width="12" height="13" rx="4" fill={skin} />
        <rect x="44" y="64" width="12" height="5" fill="#000" opacity="0.12" />
        <ellipse cx="32.5" cy="47" rx="3.5" ry="5" fill={skin} />
        <ellipse cx="67.5" cy="47" rx="3.5" ry="5" fill={skin} />
        <ellipse cx="50" cy="45" rx="17.5" ry="21" fill={`url(#${gid}sk)`} />
        {has(a, 'balaclava') ? (
          <g>
            <path d="M31 46 C30 18 70 18 69 46 C69 62 60 70 50 70 C40 70 31 62 31 46 Z" fill="#1c1f24" />
            <rect x="36" y="40" width="28" height="10" rx="5" fill={skin} />
            <g fill="#1a1412"><ellipse cx="43" cy="45" rx="2" ry="2.4" /><ellipse cx="57" cy="45" rx="2" ry="2.4" /></g>
            <path d="M43 59 h14" stroke="#000" strokeOpacity="0.5" strokeWidth="1.5" strokeLinecap="round" />
          </g>
        ) : (
          <>
            <Hair a={a} />
            <Face a={a} />
          </>
        )}
        <Hat a={a} />
        {has(a, 'earpiece') && <path d="M31 50 q-3 6 0 12 q3 6 -1 14" stroke="#cfd6dd" strokeWidth="1.2" fill="none" />}
        {has(a, 'headset') && (
          <g>
            <path d="M30 46 C30 18 70 18 70 46" stroke="#1d2024" strokeWidth="3.5" fill="none" />
            <rect x="26" y="41" width="8" height="12" rx="3" fill="#2b2f35" />
            <rect x="66" y="41" width="8" height="12" rx="3" fill="#2b2f35" />
            <path d="M30 52 Q32 62 43 61" stroke="#2b2f35" strokeWidth="2" fill="none" />
            <circle cx="44" cy="61" r="2" fill="#e8c26a" />
          </g>
        )}
        <ellipse cx="38" cy="22" rx="20" ry="9" fill="#fff" opacity="0.08" />
      </g>
    </svg>
  );
}

export function defaultAvatar(seed) {
  let h = 0;
  for (const ch of seed) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return h % AVATARS.length;
}

const PHOTO_SIZE = 128;

function toThumb(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const s = Math.min(img.width, img.height);
      const c = document.createElement('canvas');
      c.width = c.height = PHOTO_SIZE;
      c.getContext('2d').drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, PHOTO_SIZE, PHOTO_SIZE);
      URL.revokeObjectURL(url);
      resolve(c.toDataURL('image/jpeg', 0.82));
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Bad image')); };
    img.src = url;
  });
}

export function AvatarPicker({ value, onChange }) {
  const [photo, setPhoto] = useState(() => localStorage.getItem('sh_photo'));
  const fileRef = useRef(null);
  const pick = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const thumb = await toThumb(file);
      localStorage.setItem('sh_photo', thumb);
      setPhoto(thumb);
      onChange('photo');
    } catch { /* unreadable image */ }
  };
  return (
    <div className="avatar-picker" role="radiogroup" aria-label="Avatar">
      <input ref={fileRef} type="file" accept="image/*" hidden onChange={pick} />
      {photo && (
        <button type="button" role="radio" aria-checked={value === 'photo'} className={value === 'photo' ? 'on' : ''} onClick={() => onChange('photo')} title="Your photo">
          <AvatarArt id={photo} />
        </button>
      )}
      <button type="button" className="avatar-upload" onClick={() => fileRef.current?.click()} title="Upload a photo">
        <span>+</span><small>Photo</small>
      </button>
      {AVATARS.map((a, i) => (
        <button key={a.name} type="button" role="radio" aria-checked={value === i} className={value === i ? 'on' : ''} onClick={() => onChange(i)} title={a.name}>
          <AvatarArt id={i} />
        </button>
      ))}
      {MEMES.map((_, k) => AVATARS.length + k).map((i) => (
        <button key={i} type="button" role="radio" aria-checked={value === i} className={value === i ? 'on' : ''} onClick={() => onChange(i)} title={MEMES[i - AVATARS.length]}>
          <AvatarArt id={i} />
        </button>
      ))}
    </div>
  );
}
